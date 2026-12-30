// The script machine of the try-out. It does what cpp/LuaVm.cpp does in the game, instruction by
// instruction, so that a script behaves the same in both. nil is undefined, a text is a string of bytes.
import { OPS, OP, WIDE } from "./code.js";
import { LIBS, GLOBALS, VECTOR, NATIVE, gameNative, takes } from "./api.js";
import { LIB } from "./lib.js";
export const BUDGET = 300000, DEEP = 200;
export class LuaThrow { constructor(value, where = "") { this.value = value; this.where = where; } }
export class Vec { constructor(x, y, z) { this.x = Math.fround(x); this.y = Math.fround(y); this.z = Math.fround(z); } }
export class Cell { constructor(v) { this.v = v; } }
export class Func { constructor(proto, env, ups, native = null, bound) { this.proto = proto; this.env = env; this.ups = ups; this.native = native; this.bound = bound; } }
/** Something of the level. Its own fields live in a table. */
export class Thing { constructor(name) { this.name = name; this.fields = new Table(); } }
let count = 0;
/** A list for 1, 2, 3… and pairs in the order they came for the rest. */
export class Table {
  constructor() { this.list = []; this.keys = []; this.values = []; this.index = null; this.cap = 0; this.live = 0; this.meta = undefined; this.lib = null; this.id = 0; }
  get number() { return this.id ||= ++count; }
  key(k) { return k instanceof Vec ? Symbol.for(`${k.x + 0},${k.y + 0},${k.z + 0}`) : k; }
  find(k) { const i = this.index?.get(this.key(k)); return i === undefined ? -1 : i; }
  get(k) { if (typeof k === "number" && k >= 1 && k <= this.list.length && Number.isInteger(k)) return this.list[k - 1]; if (!this.index) return undefined; const i = this.index.get(k instanceof Vec ? this.key(k) : k); return i === undefined ? undefined : this.values[i]; }
  set(k, v) {
    if (typeof k === "number" && Number.isInteger(k) && k >= 1) {
      const l = this.list; if (k <= l.length) { l[k - 1] = v; if (v === undefined && k === l.length) while (l.length && l[l.length - 1] === undefined) l.pop(); return; }
      if (k === l.length + 1) { if (v === undefined) { if (this.index) this.put(k, v); return; } l.push(v); if (this.index) { this.put(k, undefined); let i; while ((i = this.index.get(l.length + 1)) !== undefined && this.values[i] !== undefined) { l.push(this.values[i]); this.put(l.length, undefined); } } return; }
    }
    this.put(k, v);
  }
  put(k, v) {
    const key = this.key(k), i = this.index?.get(key); if (i !== undefined) { if ((this.values[i] === undefined) !== (v === undefined)) this.live += v === undefined ? -1 : 1; this.values[i] = v; return; }
    if (v === undefined) return;
    if (this.keys.length >= this.cap) { const keys = this.keys, values = this.values; this.cap = Math.max(4, this.live * 2 > keys.length ? this.cap * 2 : this.cap); this.keys = []; this.values = []; this.index = new Map(); keys.forEach((x, n) => { if (values[n] !== undefined) { this.index.set(this.key(x), this.keys.length); this.keys.push(x); this.values.push(values[n]); } }); }
    this.index.set(key, this.keys.length); this.keys.push(k); this.values.push(v); this.live++;
  }
  get length() { return this.list.length; }
  /** The pair after a key: [key, value], or null at the end. */
  after(k) {
    let i = 0; if (k !== undefined) { if (typeof k === "number" && Number.isInteger(k) && k >= 1 && k <= this.list.length) i = k; else { const at = this.find(k); if (at < 0) { if (typeof k === "number" && k >= 1) i = this.list.length; else throw new LuaThrow("this key is not in the table"); } else i = this.list.length + at + 1; } }
    for (; i < this.list.length; i++) if (this.list[i] !== undefined) return [i + 1, this.list[i]];
    for (let n = i - this.list.length; n < this.keys.length; n++) if (this.values[n] !== undefined) return [this.keys[n], this.values[n]]; return null;
  }
}
export class Thread { constructor() { this.stack = []; this.sp = 0; this.frames = []; this.status = "suspended"; this.parent = null; this.task = null; this.pend = null; this.hosts = 0; this.id = ++count; } }
/** Something going on in an object: an event, or a function begun with start(). */
export class Task { constructor(owner, event) { this.owner = owner; this.event = event; this.main = new Thread(); this.main.task = this; this.main.status = "running"; this.now = this.main; this.wait = null; this.over = false; } }
export class Env { constructor(program, self, args = {}) { this.program = program; this.self = self; this.slots = new Array(program.slots).fill(undefined); this.args = new Table(); for (const [k, v] of Object.entries(args)) this.args.set(k, v); } }

const KINDS = { undefined: "nothing (nil)", boolean: "true or false", number: "a number", string: "a text" };
export const said = (v) => KINDS[typeof v] || (v instanceof Vec ? "a vec" : v instanceof Table ? "a table" : v instanceof Func ? "a function" : v instanceof Thread ? "a coroutine" : "an object");
export const typeOf = (v) => v === undefined ? "nil" : typeof v === "object" ? v instanceof Vec ? "vec" : v instanceof Table ? "table" : v instanceof Func ? "function" : v instanceof Thread ? "thread" : "object" : typeof v;
export const truth = (v) => v !== undefined && v !== false;
/** toFixed and toExponential, but a tie goes to the even digit, as in the game. */
const even = (s, long, x) => { const cut = long.length - s.length; if (cut <= 0 || !/^50*$/.test(long.slice(-cut).replace(".", ""))) return s; const t = long.slice(0, -cut).replace(/\.$/, ""); return (t.charCodeAt(t.length - 1) & 1) === 0 ? t : s; };
export const fixed = (x, d) => { const s = x.toFixed(d); return x >= 1e21 ? BigInt(x).toString() + (d ? "." + "0".repeat(d) : "") : even(d ? s : `${s}.`, x.toFixed(Math.min(100, d + 60)), x).replace(/\.$/, ""); };
export const power = (x, d) => { const [m, e] = x.toExponential(d).split("e"), [l, e2] = x.toExponential(Math.min(100, d + 60)).split("e"); return `${e === e2 ? even(d ? m : `${m}.`, l, x).replace(/\.$/, "") : m}e${e}`; };
/** The way C writes %.<digits>g. */
export function general(x, digits, sharp = false) {
  if (x === 0) return Object.is(x, -0) ? "-0" : "0"; const p = Math.max(1, digits), e = +power(x, p - 1).split("e")[1]; let s;
  if (e < -4 || e >= p) { const [m, x2] = power(x, p - 1).split("e"); s = `${sharp || !m.includes(".") ? m : m.replace(/\.?0+$/, "")}e${x2[0] === "-" ? "-" : "+"}${x2.replace(/^[-+]/, "").padStart(2, "0")}`; } else { s = fixed(x, Math.max(0, p - 1 - e)); if (!sharp && s.includes(".")) s = s.replace(/\.?0+$/, ""); } return s;
}
export const numberText = (x) => x !== x ? "nan" : x === Infinity ? "inf" : x === -Infinity ? "-inf" : Number.isInteger(x) && Math.abs(x) < 1e15 ? String(x + 0) : general(x, 7);
export function readNumber(s) { // a text as a number, the way Lua reads it
  const t = s.replace(/^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$/g, ""), h = /^([-+]?)0[xX]([0-9a-fA-F]*)(?:\.([0-9a-fA-F]*))?(?:[pP]([-+]?\d+))?$/.exec(t);
  if (h && (h[2] || h[3])) { let v = 0; for (const c of h[2]) v = v * 16 + parseInt(c, 16); let k = 1 / 16; for (const c of h[3] || "") { v += parseInt(c, 16) * k; k /= 16; } v *= 2 ** +(h[4] || 0); return h[1] === "-" ? -v : v; }
  return /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t) ? +t : undefined;
}
const LUA = 0, PCALL = 1, FAILED = 2, TRUTH = 3, NEGATE = 4, TEXT = 5, MODULE = 6, HOST = 7;
/** Whole numbers have 64 bits, worked on in two halves. */
const whole = (vm, x) => { const n = vm.number(x); if (n === undefined) throw vm.fail(`this works on whole numbers, and this is ${said(x)}`); if (!Number.isInteger(n)) throw vm.fail("this works on whole numbers only"); return BigInt.asIntN(64, BigInt(n)); };
const BITS = { [OP.BAND]: (a, b) => a & b, [OP.BOR]: (a, b) => a | b, [OP.BXOR]: (a, b) => a ^ b, [OP.SHL]: (a, b) => shift(a, b), [OP.SHR]: (a, b) => shift(a, -b) }, shift = (a, n) => n <= -64n || n >= 64n ? 0n : n >= 0n ? a << n : BigInt.asUintN(64, a) >> -n;
const EVENTS_OF = { [OP.ADD]: "__add", [OP.SUB]: "__sub", [OP.MUL]: "__mul", [OP.DIV]: "__div", [OP.MOD]: "__mod", [OP.IDIV]: "__idiv", [OP.POW]: "__pow", [OP.BAND]: "__band", [OP.BOR]: "__bor", [OP.BXOR]: "__bxor", [OP.SHL]: "__shl", [OP.SHR]: "__shr", [OP.UNM]: "__unm", [OP.BNOT]: "__bnot" };
const SIGN = { [OP.ADD]: "+", [OP.SUB]: "-", [OP.MUL]: "*", [OP.DIV]: "/", [OP.MOD]: "%", [OP.IDIV]: "//", [OP.POW]: "^", [OP.LT]: "<", [OP.LE]: "<=", [OP.GT]: ">", [OP.GE]: ">=" };

export class Vm {
  /** host: { native(key) → function (vm, values), modules: { name: program }, print(text) } */
  constructor(host = {}) { this.host = host; this.shared = new Table(); this.kept = new Table(); this.kept.lib = "kept"; this.libs = new Map(); this.funcs = new Map(); this.modules = new Map(); this.task = null; this.nested = 0; this.left = BUDGET; this.frame = 0; this.seed = 1; this.linked = new Map(); }
  fail(text) { return new LuaThrow(text, this.where()); }
  where() { for (let t = this.task?.now; t; t = t.parent) for (let i = t.frames.length - 1; i >= 0; i--) { const f = t.frames[i]; if (f.proto) return `${f.env.program.name}:${f.proto.lines[Math.max(0, f.pc - 1)]}: `; } return ""; }

  // ---- What the game gives
  entry(key) {
    let e = this.linked.get(key); if (e) return e; const put = key.endsWith("="), game = key.startsWith("MR."), x = game ? gameNative(key) : NATIVE(key); if (!x) throw new Error(`No native ${key}`);
    const title = game ? key.replace(/#\d+$/, "") : key.replace(/^self\./, "self:").replace(/=$/, ""), spec = put ? [{ name: "value", type: x.t, words: null, def: x.t === "bool" ? "" : undefined, rest: false }] : takes(x.a).filter((p) => !p.rest);
    e = { key, x, put, title: put || x.t ? key.replace("=", "") : title, kind: put ? undefined : x.kind || (x.wait ? "wait" : undefined), spec, skip: key.startsWith("self.") || key[0] === ":" ? 1 : 0, call: put ? this.host.native?.(key) : x.fn && LIB[x.fn] ? LIB[x.fn] : x.js !== undefined ? () => x.js : this.host.native?.(key) || LIB[key] };
    if (!e.call && !["pcall", "xpcall", "resume", "yield", "spawn", "require", "pairs", "tostring"].includes(e.kind)) e.call = () => undefined; this.linked.set(key, e); return e;
  }
  /** The function of a library as a value of the script. */
  func(key) { let f = this.funcs.get(key); if (!f) this.funcs.set(key, f = new Func(null, null, null, this.entry(key))); return f; }
  link(program) { return program.entries ||= program.natives.map((k) => this.entry(k)); }
  lib(name, env) {
    if (name === "args") return env.args; if (name === "shared") return this.shared; if (name === "kept") return this.kept; if (name === "_G") return env.globals ||= Object.assign(new Table(), { lib: "_G", env });
    let t = this.libs.get(name); if (!t) { this.libs.set(name, t = new Table()); t.lib = name; } return t;
  }
  member(t, k) { // what a library has under a name; undefined when nothing
    if (typeof k !== "string") return undefined;
    if (t.lib === "_G") { const at = t.env.program.globals.find(([n]) => n === k); if (at) return t.env.slots[at[1]]; if (k === "self") return t.env.self; if (k === "_G") return t; if (Object.hasOwn(LIBS, k)) return this.lib(k, t.env); return Object.hasOwn(GLOBALS, k) ? this.func(k) : undefined; }
    const table = t.lib ? LIBS[t.lib] : GLOBALS; if (!table || !Object.hasOwn(table, k)) return undefined; const key = t.lib ? `${t.lib}.${k}` : k; return table[k].t ? this.ask(key, []) : this.func(key);
  }
  ask(key, values) { const e = this.entry(key); let r = e.call(this, values); if (Array.isArray(r)) r = r[0]; return r === null ? undefined : r; }

  // ---- Reading and writing
  meta(v, event) { return v instanceof Table ? v.meta?.get(event) : undefined; }
  /** The value under a key; { call, of } when a function of the script must answer. */
  look(o, k, name) {
    for (let n = 0; n < 100; n++) {
      if (o instanceof Table) { let v = o.get(k); if (v !== undefined) return v; if (o.lib !== null) { v = this.member(o, k); if (v !== undefined || !o.meta) return v; } const h = o.meta?.get("__index"); if (h === undefined) return undefined; if (h instanceof Func) return { call: h, of: o }; o = h; continue; }
      if (typeof o === "string") return typeof k === "string" && Object.hasOwn(LIBS.string, k) ? this.func(`string.${k}`) : undefined;
      if (o instanceof Vec) { if (k === "x" || k === "y" || k === "z") return o[k]; if (typeof k === "string" && Object.hasOwn(VECTOR, k)) return this.func(`:${k}`); throw this.fail(`a vec has x, y and z, not "${this.text(k)}"`); }
      if (o instanceof Thing) { if (typeof k === "string" && Object.hasOwn(LIBS.self, k)) return LIBS.self[k].t ? this.ask(`self.${k}`, [o]) : this.func(`self.${k}`); return o.fields.get(k); }
      throw this.fail(`${name ? `"${name}"` : "this"} is ${said(o)}: it has no ${typeof k === "string" ? `"${k}"` : `[${this.text(k)}]`}`);
    }
    throw this.fail("__index goes around in circles");
  }
  /** Writes; gives back { call, of } when a function of the script must do it. */
  give(o, k, v, name) {
    for (let n = 0; n < 100; n++) {
      if (o instanceof Table) {
        if (k === undefined || k !== k) throw this.fail(`nothing can be kept under ${k === undefined ? "nil" : "nan"}`);
        if (o.lib === "_G" && typeof k === "string") { const at = o.env.program.globals.find(([g]) => g === k); if (at) { o.env.slots[at[1]] = v; return null; } } else if (o.lib === "kept") this.keepable(k, v); else if (o.lib && o.lib !== "_G") throw this.fail(`${o.lib} cannot be changed`);
        const h = o.meta && o.get(k) === undefined ? o.meta.get("__newindex") : undefined; if (h === undefined) { o.set(k, v); return null; } if (h instanceof Func) return { call: h, of: o }; o = h; continue;
      }
      if (o instanceof Thing) { const x = typeof k === "string" && Object.hasOwn(LIBS.self, k) ? LIBS.self[k] : null; if (x) { if (!x.put) throw this.fail(`"self.${k}" can be read but not changed`); const e = this.entry(`self.${k}=`), a = [o, v]; this.fit(e, a); e.call(this, a); return null; } if (k === undefined) throw this.fail("nothing can be kept under nil"); o.fields.set(k, v); return null; }
      throw this.fail(o instanceof Vec ? "this vec is not kept anywhere: put it in a name first" : `${name ? `"${name}"` : "this"} is ${said(o)}: nothing can be kept in it`);
    }
    throw this.fail("__newindex goes around in circles");
  }
  keepable(k, v) { if (typeof k !== "string") throw this.fail("kept has names only, such as kept.coins"); if (v !== undefined && !["number", "string", "boolean"].includes(typeof v) && !(v instanceof Vec)) throw this.fail(`kept can hold numbers, texts, true or false and vecs, not ${said(v)}`); }
  number(v) { return typeof v === "number" ? v : typeof v === "string" ? readNumber(v) : undefined; }
  text(v) { return typeof v === "string" ? v : typeof v === "number" ? numberText(v) : v === undefined ? "nil" : typeof v === "boolean" ? String(v) : v instanceof Vec ? `(${numberText(v.x)}, ${numberText(v.y)}, ${numberText(v.z)})` : v instanceof Table ? `table: ${v.number}` : v instanceof Func ? v.native ? `function: ${v.native.title}` : `function: ${v.proto.name}` : v instanceof Thread ? `thread: ${v.id}` : v.name; }
  same(a, b) { return a === b || (a instanceof Vec && b instanceof Vec && a.x === b.x && a.y === b.y && a.z === b.z); }
  /** The values of a call, made to be what a function of the game takes. */
  fit(e, a) {
    const { spec, skip } = e; if (skip) { const o = a[0]; if (e.key[0] === ":" ? !(o instanceof Vec) : !(o instanceof Thing)) throw this.fail(`write ":" before ${e.title.replace("self:", "").replace("self.", "").replace(":", "")}, with ${e.key[0] === ":" ? "a vec" : "an object"} on its left`); }
    for (let i = 0; i < spec.length; i++) {
      const p = spec[i], at = i + skip; let v = a[at]; if (v === undefined && p.def !== undefined) { if (p.type === "word") a[at] = p.def; else if (p.type === "bool") a[at] = false; else if (p.def !== "") a[at] = p.type === "num" ? +p.def : p.def; continue; }
      let ok = true; switch (p.type) {
        case "num": if (typeof v !== "number") { const n = this.number(v); ok = n !== undefined; a[at] = n; } break; case "str": if (typeof v === "number") a[at] = numberText(v); else ok = typeof v === "string"; break; case "bool": a[at] = truth(v); break; case "vec": ok = v instanceof Vec; break; case "tab": ok = v instanceof Table; break;
        case "func": ok = v instanceof Func || this.meta(v, "__call") !== undefined; break; case "obj": ok = v instanceof Thing; break; case "code": ok = typeof v === "string" || typeof v === "number" || v instanceof Thing; break; case "spot": ok = v instanceof Thing || v instanceof Vec; break; case "thread": ok = v instanceof Thread; break; case "word": if (!p.words.includes(v)) throw this.fail(`${e.title}: ${typeof v === "string" ? `"${v}"` : said(v)} is not one of these: ${p.words.join(", ")}`); break;
      }
      if (!ok) throw this.fail(`${e.title} needs ${{ num: "a number", str: "a text", vec: "a vec", tab: "a table", func: "a function", obj: "an object", spot: "a place or an object", code: "the name of something in the game or its address", thread: "a coroutine" }[p.type]} for "${p.name}", and this is ${said(v)}`);
    }
  }

  // ---- Calls
  /** Calls what is at S[at], with the values after it up to the top. want: how many results, -1 for all. */
  enter(t, at, want, name) {
    const S = t.stack; let f = S[at];
    for (let n = 0; !(f instanceof Func); n++) { const h = this.meta(f, "__call"); if (h === undefined || n > 20) throw this.fail(`${name ? `"${name}"` : "this"} is ${said(f)}: only a function can be called`); S.splice(at, 0, h); t.sp++; S.length = t.sp; f = h; }
    if (--this.left < 0) throw this.fail("this repeats without end: the game would freeze"); if (t.frames.length >= DEEP) throw this.fail("too many functions inside one another");
    if (f.native) { S.copyWithin(at, at + 1, t.sp); t.sp--; return this.native(t, f.native, at, want, f.bound); }
    const p = f.proto, n = t.sp - at - 1; let dots = null; if (n > p.params) { if (p.dots) dots = S.slice(at + 1 + p.params, t.sp); } else for (let i = n; i < p.params; i++) S[at + 1 + i] = undefined;
    t.sp = at + 1 + p.params; t.frames.push({ kind: LUA, func: f, proto: p, env: f.env, pc: 0, base: at + 1, ret: at, want, dots, handler: undefined }); return null;
  }
  guard(t, kind, at, want, handler) { t.frames.push({ kind, func: null, proto: null, env: null, pc: 0, base: at, ret: at, want, dots: null, handler }); }
  /** n values at S[from] are what the call at S[at] gives back. */
  settle(t, from, n, at, want) {
    const S = t.stack;
    for (;;) {
      const all = want < 0 ? n : want; if (from !== at) for (let i = 0; i < Math.min(n, all); i++) S[at + i] = S[from + i]; for (let i = n; i < all; i++) S[at + i] = undefined; t.sp = at + all;
      const g = t.frames[t.frames.length - 1]; if (!g || g.kind === LUA) return; t.frames.pop(); from = at; n = all; at = g.ret; want = g.want;
      switch (g.kind) {
        case PCALL: case FAILED: for (let i = n; i > 0; i--) S[from + i] = S[from + i - 1]; S[from] = g.kind === PCALL; n++; break;
        case TRUTH: case NEGATE: S[from] = truth(n ? S[from] : undefined) !== (g.kind === NEGATE); n = 1; break;
        case TEXT: if (typeof S[from] !== "string") throw this.fail("__tostring must give back a text"); n = 1; break;
        case MODULE: g.handler.value = n ? S[from] : undefined; if (g.handler.value === undefined) g.handler.value = true; S[from] = g.handler.value; n = 1; break;
        case HOST: t.hosts--; g.handler.values = S.slice(from, from + n); t.sp = at; this.done = g.handler; return;
      }
    }
  }
  native(t, e, at, want, bound) {
    const S = t.stack; let n = t.sp - at;
    switch (e.kind) {
      case "pcall": { if (!n) { n = 1; S[at] = undefined; t.sp++; } this.guard(t, PCALL, at, want); return this.enter(t, at, -1); }
      case "xpcall": { this.fit(e, S); const h = S[at + 1]; S.copyWithin(at + 1, at + 2, t.sp); t.sp--; this.guard(t, PCALL, at, want, h); return this.enter(t, at, -1); }
      case "resume": case "wrapped": {
        const co = bound || S[at], from = bound ? at : at + 1; if (!(co instanceof Thread)) throw this.fail(`coroutine.resume needs a coroutine, and this is ${said(co)}`); const values = S.slice(from, t.sp);
        if (co.status !== "suspended") { const m = `a ${co.status === "dead" ? "dead" : "running"} coroutine cannot be resumed`; if (bound) throw this.fail(m); S[at] = false; S[at + 1] = m; this.settle(t, at, 2, at, want); return null; }
        co.parent = t; co.task = t.task; t.status = "normal"; co.status = "running"; t.pend = { at, want, wrapped: !!bound }; t.task.now = co; this.put(co, values); return null;
      }
      case "yield": {
        if (!t.parent) throw this.fail("coroutine.yield works inside a coroutine only: use wait()"); if (t.hosts) throw this.fail("nothing can stop here"); const values = S.slice(at, t.sp); t.pend = { at, want }; t.status = "suspended"; this.back(t, true, values); return null;
      }
      case "wrap": break;
      case "spawn": { const task = new Task(t.task.owner, null), m = task.main; for (let i = 0; i < n; i++) m.stack[i] = S[at + i]; m.sp = n; if (!(S[at] instanceof Func)) throw this.fail(`start needs a function, and this is ${said(S[at])}`); this.host.spawn?.(task, t.task); task.fresh = true; S[at] = m; this.settle(t, at, 1, at, want); return null; }
      case "require": {
        const name = S[at], p = this.host.modules?.[name]; if (!p) throw this.fail(`there is no script "${this.text(name)}" that gives something back with "return"`); let m = this.modules.get(name); if (m && "value" in m) { S[at] = m.value; this.settle(t, at, 1, at, want); return null; } if (m) throw this.fail(`"${name}" and another script need each other`);
        m = {}; this.modules.set(name, m); this.link(p); const env = new Env(p, undefined); S[at] = new Func(p.protos[0], env, []); t.sp = at + 1; this.guard(t, MODULE, at, want, m); return this.enter(t, at, 1);
      }
      case "pairs": { const o = S[at], h = this.meta(o, "__pairs"); if (h !== undefined) { S[at + 1] = o; S[at] = h; t.sp = at + 2; this.guard(t, HOST + 1, at, want); return this.enter(t, at, 3); } if (o instanceof Thing) S[at + 1] = o.fields; else if (o instanceof Table) S[at + 1] = o; else throw this.fail(`pairs needs a table, and this is ${said(o)}`); S[at] = this.func("next"); S[at + 2] = undefined; this.settle(t, at, 3, at, want); return null; }
      case "tostring": { const o = n ? S[at] : undefined, h = this.meta(o, "__tostring"); if (h !== undefined) { S[at] = h; S[at + 1] = o; t.sp = at + 2; this.guard(t, TEXT, at, want); return this.enter(t, at, 1); } const m = this.meta(o, "__name"); S[at] = typeof m === "string" ? this.text(o).replace(/^table/, m) : this.text(o); this.settle(t, at, 1, at, want); return null; }
    }
    if (e.kind === "wait" && (this.nested || t.hosts)) throw this.fail(`nothing can wait here: ${e.title} takes time`);
    const a = S.slice(at, t.sp); this.fit(e, a); let r = e.call(this, a, t); if (r === null || r === undefined) r = e.x.r ? [undefined] : []; else if (!Array.isArray(r)) r = [r];
    for (let i = 0; i < r.length; i++) S[at + i] = r[i]; this.settle(t, at, r.length, at, want);
    if (e.kind === "wait") { if (this.waiting) { this.waiting.slot = want ? at : -1; t.task.wait = this.waiting; this.waiting = null; return "wait"; } } else if (e.kind === "stop" && t.task.over) return "over"; return null;
  }
  /** Values for a coroutine that begins or carries on. */
  put(co, values) { const S = co.stack; if (co.pend) { const { at, want } = co.pend; co.pend = null; values.forEach((v, i) => { S[at + i] = v; }); this.settle(co, at, values.length, at, want); } else { values.forEach((v, i) => { S[1 + i] = v; }); co.sp = 1 + values.length; this.enter(co, 0, -1); } }
  /** Values from a coroutine that stops go to the one that resumed it. */
  back(co, ok, values) { const p = co.parent; co.parent = null; p.status = "running"; p.task.now = p; const { at, want, wrapped } = p.pend; p.pend = null; if (wrapped && !ok) throw new LuaThrow(values[0]); const list = wrapped ? values : [ok, ...values]; list.forEach((v, i) => { p.stack[at + i] = v; }); this.settle(p, at, list.length, at, want); }
  /** Runs a function at once, for the functions of the machine that need one. It cannot wait. */
  invoke(f, values) {
    const t = this.task.now, S = t.stack, at = t.sp + 1, host = {}; S[at] = f; values.forEach((v, i) => { S[at + 1 + i] = v; }); t.sp = at + 1 + values.length; t.hosts++; this.nested++; const was = this.done; this.done = null; this.guard(t, HOST, at - 1, -1, host);
    // A pcall inside catches its own mistakes, and the function goes on from there: only what nothing catches gets out.
    let first = true;
    try { while (this.done !== host) { try { if (first) { first = false; this.enter(t, at, -1); } else this.loop(this.task, host); } catch (e) { const x = this.caught(e); if (this.done === host || !this.unwind(this.task, x, host)) throw x; } } } finally { this.nested--; this.done = was; } return host.values;
  }
  /** Carries on with a task until it is over or has to wait. → "over" | "wait" | an error */
  run(task) {
    const before = this.task; this.task = task; this.left = BUDGET;
    try { for (;;) { try { return this.loop(task, null); } catch (e) { const x = this.caught(e); if (!this.unwind(task, x)) { task.over = true; return x; } } } } finally { this.task = before; }
  }
  caught(e) { if (e instanceof LuaThrow) { if (e.where && typeof e.value === "string") return new LuaThrow(e.where + e.value); return e; } if (e instanceof RangeError) return new LuaThrow(`${this.where()}too many functions inside one another`); throw e; }
  /** Goes back to the nearest pcall. false: nothing catches it. */
  unwind(task, e, host = null) {
    for (;;) {
      const t = task.now;
      for (let i = t.frames.length - 1; i >= 0; i--) { const g = t.frames[i]; if (g.kind === HOST) { if (g.handler === host) return false; t.hosts--; continue; } if (g.kind !== PCALL) continue; t.frames.length = i; const S = t.stack; this.left += 1000; if (g.handler !== undefined) { S[g.ret] = g.handler; S[g.ret + 1] = e.value; t.sp = g.ret + 2; this.guard(t, FAILED, g.ret, g.want); try { this.enter(t, g.ret, -1); } catch (x) { e = this.caught(x); i = t.frames.length; continue; } } else { S[g.ret] = false; S[g.ret + 1] = e.value; this.settle(t, g.ret, 2, g.ret, g.want); } return true; }
      if (!t.parent) return false; t.status = "dead"; t.frames.length = 0; if (t.parent.pend.wrapped) { const p = t.parent; t.parent = null; p.status = "running"; p.pend = null; task.now = p; continue; } this.back(t, false, [e.value]); return true;
    }
  }

  // ---- The instructions
  loop(task, host) {
    for (;;) {
      const t = task.now, S = t.stack, f = t.frames[t.frames.length - 1];
      if (host && this.done === host) return null;
      if (!f) { t.status = "dead"; if (!t.parent) { task.over = true; task.values = S.slice(0, t.sp); return "over"; } this.back(t, true, S.slice(0, t.sp)); continue; }
      const { proto, base, env, func } = f, code = proto.code, consts = env.program.consts, natives = env.program.entries; let r = null;
      run: for (;;) {
        const w = code[f.pc++], o = w & 255, A = w >> 8; let top = t.sp;
        switch (o) {
          case OP.NIL: for (let i = 0; i < A; i++) S[top + i] = undefined; t.sp += A; break;
          case OP.TRUE: S[t.sp++] = true; break; case OP.FALSE: S[t.sp++] = false; break;
          case OP.K: { const k = consts[A]; S[t.sp++] = Array.isArray(k) ? new Vec(...k) : k; break; }
          case OP.INT: S[t.sp++] = A; break; case OP.POP: t.sp -= A; break; case OP.TOP: t.sp = base + A; break;
          case OP.LGET: S[t.sp++] = S[base + A]; break; case OP.LSET: S[base + A] = S[--t.sp]; break; case OP.CNEW: S[base + A] = new Cell(S[base + A]); break; case OP.CGET: S[t.sp++] = S[base + A].v; break; case OP.CSET: S[base + A].v = S[--t.sp]; break;
          case OP.UGET: S[t.sp++] = func.ups[A]; break; case OP.UCGET: S[t.sp++] = func.ups[A].v; break; case OP.UCSET: func.ups[A].v = S[--t.sp]; break;
          case OP.EGET: S[t.sp++] = env.slots[A]; break; case OP.ESET: env.slots[A] = S[--t.sp]; break; case OP.SELF: S[t.sp++] = env.self; break; case OP.LIB: S[t.sp++] = this.lib(consts[A], env); break;
          case OP.CLOS: { const p = env.program.protos[A], ups = p.ups.map((u) => u?.from === "slot" ? S[base + u.at] : u?.from === "up" ? func.ups[u.at] : undefined), n = new Func(p, env, ups); p.ups.forEach((u, i) => { if (u.from === "self") ups[i] = n; }); S[t.sp++] = n; break; }
          case OP.TABLE: S[t.sp++] = new Table(); break;
          case OP.GETF: case OP.GETI: {
            const k = o === OP.GETF ? consts[A] : S[--top], at = top - 1, v = this.look(S[at], k, proto.names?.[f.pc - 1]); if (v instanceof Object && v.call) { S[at] = v.call; S[at + 1] = v.of; S[at + 2] = k; t.sp = at + 3; r = this.enter(t, at, 1); break run; } S[at] = v; t.sp = top; break;
          }
          case OP.SETF: case OP.SETI: {
            const v = S[top - 1], k = o === OP.SETF ? consts[A] : S[top - 2], at = o === OP.SETF ? top - 2 : top - 3, h = this.give(S[at], k, v, proto.names?.[f.pc - 1]); if (h) { S[at] = h.call; S[at + 1] = h.of; S[at + 2] = k; S[at + 3] = v; t.sp = at + 4; r = this.enter(t, at, 0); break run; } t.sp = at; break;
          }
          case OP.KEEPF: S[top - 2].set(consts[A], S[top - 1]); t.sp--; break;
          case OP.KEEPI: { const k = S[top - 2]; if (k === undefined || k !== k) throw this.fail("nothing can be kept under nil"); S[top - 3].set(k, S[top - 1]); t.sp -= 2; break; }
          case OP.KEEPA: S[top - 2].set(A, S[top - 1]); t.sp--; break;
          case OP.KEEPL: { const first = code[f.pc++], l = S[base + A]; for (let i = base + A + 1; i < top; i++) l.set(first + i - base - A - 1, S[i]); t.sp = base + A + 1; break; }
          case OP.PUTC: {
            const off = code[f.pc++] | 0, k = consts[A], v = S[top - 1], x = S[top - 2]; if (x instanceof Vec) { const n = this.number(v); if (n === undefined) throw this.fail(`"${k}" of a vec is a number, and this is ${said(v)}`); S[top - 2] = new Vec(k === "x" ? n : x.x, k === "y" ? n : x.y, k === "z" ? n : x.z); t.sp--; break; }
            const h = this.give(x, k, v, proto.names?.[f.pc - 2]); f.pc += off; if (h) { S[top - 2] = h.call; S[top - 1] = h.of; S[top] = k; S[top + 1] = v; t.sp = top + 2; r = this.enter(t, top - 2, 0); break run; } t.sp -= 2; break;
          }
          case OP.ADD: case OP.SUB: case OP.MUL: case OP.DIV: case OP.MOD: case OP.IDIV: case OP.POW: {
            const a = S[top - 2], b = S[top - 1]; if (typeof a === "number" && typeof b === "number") { S[top - 2] = arithmetic(o, a, b); t.sp--; break; }
            const v = this.mixed(o, a, b); if (v === undefined) { r = this.event(t, o, a, b, proto.names?.[f.pc - 1]); break run; } S[top - 2] = v; t.sp--; break;
          }
          case OP.BAND: case OP.BOR: case OP.BXOR: case OP.SHL: case OP.SHR: { const a = S[top - 2], b = S[top - 1]; if (this.meta(a, EVENTS_OF[o]) !== undefined || this.meta(b, EVENTS_OF[o]) !== undefined) { r = this.event(t, o, a, b); break run; } S[top - 2] = Number(BigInt.asIntN(64, BITS[o](whole(this, a), whole(this, b)))); t.sp--; break; }
          case OP.UNM: { const a = S[top - 1]; if (typeof a === "number") S[top - 1] = -a; else if (a instanceof Vec) S[top - 1] = new Vec(-a.x, -a.y, -a.z); else if (typeof a === "string" && readNumber(a) !== undefined) S[top - 1] = -readNumber(a); else { S[top] = a; t.sp++; r = this.event(t, o, a, a); break run; } break; }
          case OP.BNOT: { const a = S[top - 1]; if (this.meta(a, "__bnot") !== undefined) { S[top] = a; t.sp++; r = this.event(t, o, a, a); break run; } S[top - 1] = Number(BigInt.asIntN(64, ~whole(this, a))); break; }
          case OP.NOT: S[top - 1] = !truth(S[top - 1]); break;
          case OP.LEN: { const a = S[top - 1]; if (typeof a === "string") { S[top - 1] = a.length; break; } if (!(a instanceof Table)) throw this.fail(`"#" counts a table or a text, and this is ${said(a)}`); const h = this.meta(a, "__len"); if (h !== undefined) { S[top - 1] = h; S[top] = a; t.sp++; r = this.enter(t, top - 1, 1); break run; } S[top - 1] = a.length; break; }
          case OP.CAT: {
            const at = base + A; while (t.sp - at > 1) {
              const y = t.sp - 1, a = S[y - 1], b = S[y], h = this.meta(a, "__concat") ?? this.meta(b, "__concat"); if (h !== undefined) { S[y + 1] = b; S[y] = a; S[y - 1] = h; t.sp = y + 2; f.pc--; r = this.enter(t, y - 1, 1); break run; }
              for (const v of [a, b]) if (v === undefined || v instanceof Table || v instanceof Func || v instanceof Thread || v instanceof Thing) throw this.fail(`".." joins texts and numbers, and this is ${said(v)}`); S[y - 1] = this.text(a) + this.text(b); t.sp--;
            } break;
          }
          case OP.EQ: case OP.NE: { const a = S[top - 2], b = S[top - 1], want = o === OP.EQ; let v = this.same(a, b); if (!v && a instanceof Table && b instanceof Table) { const h = this.meta(a, "__eq") ?? this.meta(b, "__eq"); if (h !== undefined) { r = this.compare(t, h, a, b, !want); break run; } } S[top - 2] = v === want; t.sp--; break; }
          case OP.LT: case OP.LE: case OP.GT: case OP.GE: {
            const a = S[top - 2], b = S[top - 1]; if (typeof a === typeof b && (typeof a === "number" || typeof a === "string")) { S[top - 2] = o === OP.LT ? a < b : o === OP.LE ? a <= b : o === OP.GT ? a > b : a >= b; t.sp--; break; }
            const swap = o === OP.GT || o === OP.GE, name = o === OP.LT || o === OP.GT ? "__lt" : "__le", h = this.meta(a, name) ?? this.meta(b, name); if (h === undefined) throw this.fail(`"${SIGN[o]}" compares two numbers or two texts, not ${said(a)} and ${said(b)}`); r = this.compare(t, h, swap ? b : a, swap ? a : b, false); break run;
          }
          case OP.JMP: f.pc += A; if (A < 0) this.beat(); break;
          case OP.JF: if (!truth(S[--t.sp])) f.pc += A; break; case OP.JT: if (truth(S[--t.sp])) { f.pc += A; if (A < 0) this.beat(); } break;
          case OP.JFK: if (!truth(S[top - 1])) f.pc += A; else t.sp--; break; case OP.JTK: if (truth(S[top - 1])) f.pc += A; else t.sp--; break;
          case OP.CALL: r = this.enter(t, base + (A & 0xfff), ((A >> 12) & 0xfff) - 1, proto.names?.[f.pc - 1]); break run;
          case OP.NCALL: { const e = natives[code[f.pc++]]; r = this.native(t, e, base + (A & 0xfff), ((A >> 12) & 0xfff) - 1); if (r || e.kind) break run; break; }
          case OP.SELFM: { const k = consts[A], x = S[top - 1], v = this.look(x, k, proto.names?.[f.pc - 1]); if (v instanceof Object && v.call) { S[top] = v.call; S[top + 1] = v.of; S[top + 2] = k; t.sp = top + 3; f.method = top; S[top - 1] = x; this.nested++; let got; try { t.sp = top; got = this.invoke(v.call, [v.of, k])[0]; } finally { this.nested--; } if (got === undefined) throw this.fail(`there is no "${k}" to call here`); S[top - 1] = got; S[top] = x; t.sp = top + 1; break; } if (v === undefined) throw this.fail(`there is no "${k}" to call here`); S[top - 1] = v; S[top] = x; t.sp++; break; }
          case OP.TAIL: { const at = base + (A & 0xfff), c = S[at]; if (!(c instanceof Func) || c.native) { r = this.enter(t, at, -1, proto.names?.[f.pc - 1]); break run; } t.frames.pop(); for (let i = at; i < t.sp; i++) S[f.ret + i - at] = S[i]; t.sp = f.ret + t.sp - at; r = this.enter(t, f.ret, f.want); break run; }
          case OP.RET: { const from = base + A, n = t.sp - from; t.frames.pop(); this.settle(t, from, n, f.ret, f.want); break run; }
          case OP.DOTS: { const want = A - 1, d = f.dots || [], n = want < 0 ? d.length : want; for (let i = 0; i < n; i++) S[top + i] = d[i]; t.sp += n; break; }
          case OP.FPREP: { const off = code[f.pc++] | 0, at = base + A; for (let i = 0; i < 3; i++) { const n = this.number(S[at + i]); if (n === undefined) throw this.fail(`"for" counts with numbers, and this is ${said(S[at + i])}`); S[at + i] = n; } if (S[at + 2] === 0) throw this.fail("a step of 0 never ends"); if (S[at + 2] > 0 ? !(S[at] <= S[at + 1]) : !(S[at] >= S[at + 1])) f.pc += off; break; }
          case OP.FLOOP: { const off = code[f.pc++] | 0, at = base + A; S[at] += S[at + 2]; if (S[at + 2] > 0 ? S[at] <= S[at + 1] : S[at] >= S[at + 1]) { f.pc += off; this.beat(); } break; }
          case OP.GCALL: { const at = base + (A & 0xfff); S[at + 3] = S[at]; S[at + 4] = S[at + 1]; S[at + 5] = S[at + 2]; t.sp = at + 6; r = this.enter(t, at + 3, ((A >> 12) & 0xfff) - 1); break run; }
          case OP.GTEST: { const off = code[f.pc++] | 0, at = base + A; if (S[at + 3] === undefined) { t.sp = at + 3; break; } S[at + 2] = S[at + 3]; f.pc += off; break; }
          case OP.CLOSE: { const x = S[base + A] instanceof Cell ? S[base + A].v : S[base + A]; if (!truth(x)) break; const h = this.meta(x, "__close"); if (h === undefined) throw this.fail("a <close> value needs __close in its metatable"); S[top] = h; S[top + 1] = x; S[top + 2] = undefined; t.sp = top + 3; r = this.enter(t, top, 0); break run; }
          default: throw new Error(`Unknown instruction ${OPS[o]}`);
        }
      }
      if (r === "wait" || r === "over") return r;
    }
  }
  beat() { if (--this.left < 0) throw this.fail("this repeats without end: put wait() inside"); }
  /** What is not two numbers: vecs, texts that are numbers. undefined when only a metatable can answer. */
  mixed(o, a, b) {
    const A = a instanceof Vec, B = b instanceof Vec;
    if (A && B) { if (o === OP.ADD) return new Vec(a.x + b.x, a.y + b.y, a.z + b.z); if (o === OP.SUB) return new Vec(a.x - b.x, a.y - b.y, a.z - b.z); return undefined; }
    if (A && typeof b === "number") { if (o === OP.MUL) return new Vec(a.x * Math.fround(b), a.y * Math.fround(b), a.z * Math.fround(b)); if (o === OP.DIV) return new Vec(a.x / Math.fround(b), a.y / Math.fround(b), a.z / Math.fround(b)); return undefined; } if (B && typeof a === "number") return o === OP.MUL ? new Vec(b.x * Math.fround(a), b.y * Math.fround(a), b.z * Math.fround(a)) : undefined;
    const x = this.number(a), y = this.number(b); return x === undefined || y === undefined ? undefined : arithmetic(o, x, y);
  }
  event(t, o, a, b, names) {
    const h = this.meta(a, EVENTS_OF[o]) ?? this.meta(b, EVENTS_OF[o]);
    if (h === undefined) { if (o === OP.UNM) throw this.fail(`"-" works on numbers and vecs, and this is ${said(a)}`); if (a instanceof Vec || b instanceof Vec) { const other = a instanceof Vec ? b : a; if (other instanceof Vec || typeof other === "number") throw this.fail(`"${SIGN[o]}" cannot join ${said(a)} and ${said(b)}`); } const first = this.number(a) === undefined && !(a instanceof Vec), n = names?.[first ? 0 : 1]; throw this.fail(`"${SIGN[o]}" works on numbers, and ${n ? `"${n}"` : "this"} is ${said(first ? a : b)}`); }
    const S = t.stack, at = t.sp - 2; S[at] = h; S[at + 1] = a; S[at + 2] = b; t.sp = at + 3; return this.enter(t, at, 1);
  }
  compare(t, h, a, b, negate) { const S = t.stack, at = t.sp - 2; S[at] = h; S[at + 1] = a; S[at + 2] = b; t.sp = at + 3; this.guard(t, negate ? NEGATE : TRUTH, at, 1); return this.enter(t, at, 1); }

  // ---- For the library
  random() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return (this.seed >>> 8) / 16777216; }
  /** tostring() at once. */
  shown(v) { const h = this.meta(v, "__tostring"); if (h !== undefined) { const r = this.invoke(h, [v])[0]; if (typeof r !== "string") throw this.fail("__tostring must give back a text"); return r; } const m = this.meta(v, "__name"); return typeof m === "string" ? this.text(v).replace(/^table/, m) : this.text(v); }
  /** t[k] at once, with metatables. */
  now(t, k) { const v = this.look(t, k); return v instanceof Object && v.call ? this.invoke(v.call, [v.of, k])[0] : v; }
  less(a, b) { if (typeof a === typeof b && (typeof a === "number" || typeof a === "string")) return a < b; const h = this.meta(a, "__lt") ?? this.meta(b, "__lt"); if (h === undefined) throw this.fail(`"<" compares two numbers or two texts, not ${said(a)} and ${said(b)}`); return truth(this.invoke(h, [a, b])[0]); }

  // ---- Waiting
  sleep(seconds) { this.waiting = { timer: 0, length: Math.max(1, framesOf(seconds)) }; }
  /** set(part from 0 to 1) is called on every frame. */
  glide(seconds, smooth, set) { this.waiting = { timer: 0, length: Math.max(1, framesOf(seconds)), smooth, set }; }
  /** Until a question says no; a function of the script: until it says yes. */
  until(ask) { this.waiting = ask instanceof Func || ask instanceof Table ? { test: ask } : { ask }; }
  /** One frame of waiting. true: the task can carry on. */
  ready(task) {
    const w = task.wait; if (w.test) { this.task = task; this.left = BUDGET; try { if (!truth(this.invoke(w.test, [])[0])) return false; } finally { this.task = null; } } else if (w.ask) { const r = w.ask(); if (r === true) return false; w.value = r === false ? undefined : r; }
    else { w.timer++; if (w.set) { const p = Math.min(1, w.timer / w.length); w.set(w.timer >= w.length ? 1 : w.smooth ? p * p * (3 - 2 * p) : p); } if (w.timer < w.length) return false; }
    if (w.slot >= 0 && w.value !== undefined) task.now.stack[w.slot] = w.value; task.wait = null; return true;
  }
  /** A task that calls a function with some values. It does not run yet. */
  task_(owner, f, values = [], event = null) { const task = new Task(owner, event), m = task.main; m.stack[0] = f; values.forEach((v, i) => { m.stack[1 + i] = v; }); m.sp = 1 + values.length; task.fresh = true; return task; }
  begin(task) { if (task.fresh) { task.fresh = false; const before = this.task; this.task = task; this.left = BUDGET; try { const r = this.enter(task.main, 0, 0); if (r === "wait") return r; if (task.over) return "over"; } catch (e) { const x = this.caught(e); if (!this.unwind(task, x)) { task.over = true; return x; } } finally { this.task = before; } } return this.run(task); }
}
export const framesOf = (s) => (s > 0 ? Math.floor(Math.fround(Math.fround(s) * 60 + 0.5)) : 0);
export function arithmetic(o, a, b) {
  switch (o) { case OP.ADD: return a + b; case OP.SUB: return a - b; case OP.MUL: return a * b; case OP.DIV: return a / b; case OP.MOD: { if (b === Infinity) return a >= 0 ? a : a === -Infinity ? NaN : b; if (b === -Infinity) return a <= 0 ? a : a === Infinity ? NaN : b; const r = a % b; return r !== 0 && (r < 0) !== (b < 0) ? r + b : r; } case OP.IDIV: return Math.floor(a / b); case OP.POW: return a ** b; }
}

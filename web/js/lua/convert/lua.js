// Turns modules of Syati written in C++ into one script: the classes with where each member is, the functions of
// the game they call by name, their own functions, and what Kamek changes. Everything is worked out from the
// headers and the list of symbols; what has no way in Lua is said in the report and never made up.
import { T, ptr, cls, plain, value, key, code, classCode, layout, same, isInt, isVoid, isText, isWide, isVec, decay, said, symbolOf, className, sizeOf } from "./types.js";
import { CxxError, lex } from "./lex.js";
import { memberOf } from "./cxx.js";
import { dataOf, NATIVE_DATA } from "./modules.js";
import { LIBS, GLOBALS, MOD_EVENTS } from "../api.js";
import { V, P, num, number, quote, strip, chain, baseAt } from "./values.js";
import { Body, commentLines, each } from "./body.js";
import { Assembly } from "./asm.js";
import { placeOf } from "../kamek.js";

const KEYWORDS = "and break do else elseif end false for function goto if in local nil not or repeat return then true until while".split(" "), hex = (n) => `0x${n.toString(16).toUpperCase()}`;
const NAMES = { "()": "call", "[]": "at", "+": "plus", "-": "minus", "*": "times", "/": "over", "==": "equals", "!=": "differs", "=": "assign", "<": "less", ">": "more", "<=": "atMost", ">=": "atLeast", "+=": "add", "-=": "take", "*=": "scale", "/=": "divide", "->": "arrow", "++": "next", "--": "previous", "!": "isNot", "&": "both", "|": "either", "<<": "left", ">>": "right", "&&": "andAlso", "||": "orElse", "~": "flip", ",": "comma", new: "new_", delete: "delete_" };
/** What the scripts need now and then, written at their beginning. */
const HELPERS = {
  copyOf: "-- A copy that is there until the function the game called ends.\nlocal function copyOf(type, from)\n  local to = cpp.temp(type, {})\n  cpp.copy(to, from)\n  return to\nend",
  times: "-- Two whole numbers multiplied as 32 bits hold them: a number of Lua has 53.\nlocal function times(a, b)\n  a, b = cpp.u32(a), cpp.u32(b)\n  return a * (b & 0xFFFF) + (a * (b >> 16) & 0xFFFF) * 0x10000\nend",
  vecMul: "local function vecMul(a, b) return vec(a.x * b.x, a.y * b.y, a.z * b.z) end", vecDiv: "local function vecDiv(a, b) return vec(a.x / b.x, a.y / b.y, a.z / b.z) end",
  vecNear: "local function vecNear(a, b, far) return math.abs(a.x - b.x) <= far and math.abs(a.y - b.y) <= far and math.abs(a.z - b.z) <= far end",
  zeros: "-- How many bits are 0 before the first 1.\nlocal function zeros(n)\n  n = cpp.u32(n)\n  local count = 32\n  while n > 0 do\n    n = n >> 1\n    count = count - 1\n  end\n  return count\nend",
  highOf: "-- The upper half of two numbers multiplied, which takes 64 bits.\nlocal function highOf(a, b)\n  a, b = cpp.u32(a), cpp.u32(b)\n  local low, high = b & 0xFFFF, b >> 16\n  local middle = (a & 0xFFFF) * low // 0x10000 + (a >> 16) * low\n  return (a >> 16) * high + (middle + (a & 0xFFFF) * high) // 0x10000\nend",
  compared: "-- What a comparison leaves in the register of the conditions.\nlocal function compared(cr, a, b) return cr & 0x0FFFFFFF | (a < b and 0x80000000 or a > b and 0x40000000 or 0x20000000) end",
  unknown: "-- For what had no translation.\nlocal function unknown(what) \n  error(what, 2)\n  return shared.none\nend",
  asFunction: "-- An address as a function, when there is one.\nlocal function asFunction(where, takes)\n  if where == nil or where == 0 then return nil end\n  return cpp.fn(where, takes)\nend",
  callMember: "-- (object->*pointer)(…): C++ keeps how far the object is, where its table is and the function.\nlocal function callMember(pointer, takes, object, ...)\n  local at, where = cpp.address(object) + pointer[0], pointer[2]\n  if pointer[1] >= 0 then where = cpp.cast(\"u32*\", cpp.cast(\"u32*\", at + pointer[1])[0] + where)[0] end\n  return kamek.run(cpp.u32(where), takes, cpp.cast(\"void*\", at), ...)\nend",
  packed: "-- What comes after \"...\", as va_list has it: every value in one row.\nlocal function packed(types, ...)\n  local row, at, values = cpp.temp(\"u32[40]\"), 0, { ... }\n  local odd, i = cpp.address(row) // 4 % 2, 0\n  for type in types:gmatch(\"%w+\") do\n    i = i + 1\n    if type == \"u32\" then\n      row[at] = cpp.address(values[i])\n      at = at + 1\n    else\n      if (at + odd) % 2 == 1 then at = at + 1 end\n      cpp.cast(type .. \"*\", row + at)[0] = values[i]\n      at = at + 2\n    end\n  end\n  return cpp.temp(\"u32[3]\", { 0x08080000, cpp.address(row), cpp.address(row) })\nend",
};
const HELPS_NEED = { highOf: ["highOf"] };

export class Writer extends Assembly(Body) {
  /** read: what readModules gives. chosen: the modules that are converted whole. symbols: Map of name → address in the region. */
  constructor(read, { chosen, symbols = null, region = "E" } = {}) {
    super(); this.cxx = read.cxx; this.read = read; this.chosen = new Set(chosen); this.symbols = symbols; this.region = region; this.skipped = read.skipped || new Set(); this.shownNames = new Map(); this.shownOf = new Map(); this.passes = 0; this.extra = new Map(); for (const m of read.modules || []) for (const n of [`sb4${region}`.toLowerCase(), { E: "usa", P: "pal", J: "jpn", K: "kor", W: "twn" }[region]]) for (const l of (m.files.get(`symbols/${n}.txt`)?.text || "").split(/\r?\n/)) { const i = l.lastIndexOf("="), a = parseInt(l.slice(i + 1)); if (i > 0 && a) this.extra.set(l.slice(0, i).trim(), a >>> 0); } const v = [...(this.cxx.root.own("TVec3f") || [])][0]; this.vecT = v?.t;
    if (symbols) { this.near = new Map(); for (const s of symbols.keys()) { const i = s.indexOf("__", 1), k = i < 0 ? s : s.slice(0, i); (this.near.get(k) || this.near.set(k, []).get(k)).push(s); } this.places = [...symbols].filter(([n, a]) => a >= 0x80000000 && placeOf(n)).sort((a, b) => a[1] - b[1]); }
  }
  vecType() { return this.vecT ? plain(this.vecT) : (this.problem("The headers have no TVec3f"), T.float); }
  begin() {
    this.classes = new Map(); this.spaces = new Map(); this.globals = new Map(); this.names = new Map(); this.taken = new Set([...KEYWORDS, ...Object.keys(LIBS), ...Object.keys(GLOBALS), ...Object.keys(MOD_EVENTS), ...Object.keys(HELPERS), "MR", "object", "mod", "self", "_G", "_ENV", "_"]); this.locals = new Set(); this.helps = new Set(); this.problems = []; this.settled = 0; this.todo = []; this.wrote = []; this.gameVars = []; this.vars = []; this.starts = []; this.hooks = []; this.objects = []; this.lost = []; this.owns = new Map(); this.works = new Map(); this.doing = new Map(); this.gone = new Set(); this.restart = false; this.o = []; this.scopes = [new Set()]; this.fn = null; this.loose = null;
  }
  keyword(n) { return KEYWORDS.includes(n); }
  problem(message, at = null) { this.problems.push({ message, file: at?.file || this.fn?.f?.file || "", line: at?.line || this.fn?.f?.line || 0 }); }
  lib(n) { return n; }
  help(n) { this.helps.add(n); for (const x of HELPS_NEED[n] || []) this.helps.add(x); return n; }
  clean(n) { let s = String(n || "value").replace(/[^\w]/g, "_").replace(/_+$/, ""); if (!s) s = "value"; return /^\d/.test(s) ? `_${s}` : s; }
  top(name) { let n = this.clean(name); const used = (x) => this.taken.has(x) || this.locals.has(x); if (used(n)) { let i = 2; while (used(`${n}${i}`)) i++; n = `${n}${i}`; } this.taken.add(n); return n; }
  show(t) { try { return said(t); } catch { return "something"; } }

  // ---- Types
  /** The name of a class in the scripts: only one has it. */
  shown(d) { if (!this.shownOf.has(d)) { let n = className(d); if (!n.includes("::") && /^[a-z]/.test(n)) n = n[0].toUpperCase() + n.slice(1); if (/^(Registers)$/.test(n)) n += "_"; if (this.shownNames.has(n)) { let i = 2; while (this.shownNames.has(`${n}_${i}`)) i++; n = `${n}_${i}`; } this.shownNames.set(n, d); this.shownOf.set(d, n); } return this.shownOf.get(d); }
  sized(t) { if (t.k === "arr") this.sized(t.of); else if (t.k === "cls" && !isVec(t)) this.use(t.d); }
  say(t) {
    switch (t.k) { case "cls": if (isVec(t)) return "vec"; this.use(t.d); return this.shown(t.d); case "ref": return this.say(ptr(t.to)); case "arr": { let n = "", x = t; while (x.k === "arr") { n += `[${x.n || 0}]`; x = x.of; } return (x.k === "ptr" && x.to.k === "fn" ? "u32" : this.say(x)) + n; } case "fn": return `fn ${this.sign(t)}`; case "ptr": { const u = t.to; if (isText(t)) return "text"; if (isWide(t)) return "u16*"; if (isVoid(u)) return "void*"; if (u.k === "fn") return `fn ${this.sign(u)}`; if (u.k === "cls") return isVec(u) ? "vec*" : `${this.shown(u.d)}*`; if (u.k === "ptr" && u.to.k === "fn") return "u32*"; return `${this.say(u)}*`; } default: return said(t); }
  }
  /** What a function takes and gives back. */
  sign(t, f = null, self = null, game = false) {
    if (f?.dtor) return "(s16)"; const a = t.params.map((p, i) => (p.k === "ref" && p.to.c && isVec(p.to) ? (game || (f && !this.asValue(f, i)) ? "vec*" : "vec") : p.k === "ref" && f && !game && this.asValue(f, i) ? this.say(plain(p.to)) : this.say(decay(p)))); if (self) a.unshift(this.say(self)); if (f?.more) a.push(...f.more.map((x) => this.say(x)));
    return `(${a.join(", ")})${f?.ctor ? (f.gives ? ` -> ${f.gives}*` : "") : isVoid(t.ret) ? "" : ` -> ${t.ret.k === "cls" ? "=" : ""}${this.say(t.ret)}`}`;
  }

  // ---- What the game has
  has(s) { return !this.symbols || this.symbols.has(s.replace(/[+-]0x[\dA-F]+$/, "")); }
  /** A name as the list of the game has it: some are only in the list of the module, or say their address. */
  listed(n) { if (!this.symbols || this.symbols.has(n)) return n; const a = this.extra.get(n) ?? (/^__kAutoMap_[\dA-Fa-f]{8}$/.test(n) ? parseInt(n.slice(-8), 16) : null); return (a && this.nearest(a)) || n; }
  symbol(d) { const s = this.listed(symbolOf(d)); if (this.has(s) || d.d === "var") return s; if (d.gameName !== undefined) return d.gameName || s; const path = d.owner?.path || [], i = s.indexOf("__", 1), list = this.near.get(i < 0 ? s : s.slice(0, i)) || [], own = path.length ? classCode({ path }) : "", args = /F([^F]*(?:F.*)?)$/.exec(s.slice(i + 2 + own.length))?.[1] || "", loose = (x) => x.replace(/l/g, "i"), body = (x) => x.slice(i + 2 + own.length).replace(/^C?F/, ""), l = list.filter((x) => x.slice(i + 2).startsWith(own) && /^C?F/.test(x.slice(i + 2 + own.length))); const hit = l.find((x) => loose(body(x)) === loose(args)); if (hit) return (d.gameName = hit); d.gameName = null; return s; }
  /** An address as the name before it and how far it is, which is right in every region. */
  nearest(a) { if (!this.places?.length) return null; let lo = 0, hi = this.places.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.places[m][1] <= a) lo = m; else hi = m - 1; } const [n, at] = this.places[lo]; if (at > a || a - at > 0x20000) return null; return a === at ? n : `${n}+${hex(a - at)}`; }
  mine(path) { return !!path && !!this.read.ownerOf(path); }
  gameClass(d) { return !this.mine(d.file); }

  // ---- Classes
  use(d) {
    if (this.touched) this.touched.add(d); let c = this.classes.get(d); if (c) return c; if (d.bases[0] && !isVec(cls(d.bases[0].d))) this.use(d.bases[0].d); c = { d, lua: null, rows: new Map(), used: new Map(), names: new Map(), game: this.gameClass(d) }; this.classes.set(d, c); c.lua = this.top(d.path.at(-1).replace(/^@unnamed.*@$/, "Unnamed")); if (!d.complete) return c; const l = layout(d);
    if (l.slots.length) { if (c.game) { const vt = `__vt__${classCode(d)}`; if (this.symbols?.has(vt)) c.rows.set("__vt", `${vt} ${hex(8 + l.slots.length * 4)} @${hex(l.vptr)}`); else { if (l.vptr >= 0) c.rows.set("__vt", `@${hex(l.vptr)}`); c.bare = true; } } else if (!d.bases.length || !layout(d.bases[0].d).slots.length) c.rows.set("__vt", `@${hex(l.vptr)}`); }
    if (!c.game) { for (const m of d.members) if (m.k === "var" && !m.v.static && m.v.name) this.fieldName(d, m.v, m.v.at); for (const m of d.members) if (m.k === "fn" && m.f.virtual && !this.absent(m.f)) this.nameOf(m.f); for (const x of chain(d)) if (x !== d && this.classes.get(x)?.bare) this.wholeTable(x); } return c;
  }
  /** A function that is only declared, and not in the list of the game: it matters once an object of the class is made here. */
  absent(f) { return !f.cut && !f.from?.m && !f.pure && !!this.symbols && !this.has(this.symbol(f)); }
  /** The functions of a class whose table the list of symbols does not have. */
  wholeTable(d) { const c = this.classes.get(d); if (c.filled) return; c.filled = true; for (const f of layout(d).slots) if (f.cls === d) this.nameOf(f); }
  family(d) { const l = chain(d).map((x) => this.classes.get(x)).filter(Boolean); for (const [x, c] of this.classes) if (x !== d && chain(x).includes(d)) l.push(c); return l; }
  /** A name for a member that nothing else in the class, in those before and in those after it has. */
  memberName(d, want, x) { const c = this.use(d), had = c.names.get(x); if (had) return had; let n = this.clean(want); if (KEYWORDS.includes(n) || n === "__vt" || (["construct", "destroy"].includes(n) && !x.ctor && !x.dtor)) n += "_"; const all = this.family(d), used = (y) => all.some((k) => k.used.has(y)); if (used(n)) { let i = 2; while (used(`${n}_${i}`)) i++; n = `${n}_${i}`; } c.used.set(n, x); c.names.set(x, n); return n; }
  fieldName(d, f, at) { const c = this.use(d), had = c.names.get(f), n = had || this.memberName(d, f.name || "value", f); if (!had) c.rows.set(n, `${this.say(f.t)} @${hex(at)}${f.bits !== undefined ? `:${f.shift}:${f.bits}` : ""}`); return n; }
  /** Where a virtual function was said first. */
  rootOf(f) { layout(f.cls); let r = f; for (const d of chain(f.cls)) { const s = layout(d).slots; if (s.length > f.slot) r = s[f.slot]; } return r; }
  slotOf(f) { return 8 + f.slot * 4; }

  // ---- Functions
  /** Whether the scripts have the function themselves: otherwise the game does. */
  owned(f) {
    let r = this.owns.get(f); if (r !== undefined) return r; const s = this.symbol(f), body = !!(f.cut || f.from?.m); r = !body ? false : !this.has(s) || !this.symbols ? true : !f.header || this.mine(f.file) ? true : !!f.cut && f.cut[1] - f.cut[0] < 40 && !f.asm; this.owns.set(f, r);
    if (!body && !f.pure && this.symbols && !this.has(s) && !this.gone.has(f)) { this.gone.add(f); this.problem(`The game has no function "${s}"`, f.at); } return r;
  }
  opName(f) { return f.ctor ? "construct" : f.dtor ? "destroy" : f.op === "conv" ? `to_${this.clean(said(f.t.ret).replace(/\*/g, ""))}` : f.op ? NAMES[f.op] || "op" : f.name; }
  nameOf(f, more = null) {
    if (more?.length) { const k = more.map((t) => this.say(t)).join(","); f = (f.forms ||= new Map()).get(k) || (f.forms.set(k, { ...f, more, forms: null, symbol: symbolOf(f), one: f }), f.forms.get(k)); }
    const own = this.owned(f.one || f), method = f.cls && !isVec(cls(f.cls)); if (own) this.code = true;
    if (method) {
      const d = f.cls, root = f.virtual ? this.rootOf(f) : f, n = this.memberName(root.cls, this.opName(root), root); if (f.virtual) { const c = this.use(root.cls); if (!c.rows.has(n)) c.rows.set(n, `virtual ${hex(this.slotOf(root))} ${!this.owned(root) && !root.pure && this.has(this.symbol(root)) && this.symbols ? `${this.symbol(root)} ` : ""}${this.sign(root.t, root.dtor ? root : null)}`); }
      if (own) this.enqueue(f, n); else if (!f.pure && root !== f) { const c = this.use(d); if (!c.rows.has(n) && this.has(this.symbol(f))) { c.rows.set(n, `virtual ${hex(this.slotOf(root))} ${this.symbol(f)} ${this.sign(root.t, root.dtor ? root : null)}`); } } else if (!f.virtual) { const c = this.use(d); if (!c.rows.has(n) && !this.gone.has(f)) { if (f.ctor && n !== "construct") f.gives = this.shown(d); c.rows.set(n, `${f.static ? "static " : ""}${this.symbol(f)} ${this.sign(f.t, f, null, true)}`); } } return n;
    }
    let n = this.names.get(f); if (!own && this.gone.has(f.one || f)) { if (!n) { n = this.top(this.opName(f)); this.names.set(f, n); this.lost.push(`function ${n}() error(${quote(`The game has no function "${this.symbol(f.one || f)}"`)}) end`); } return n; } if (own) { if (!n) { const vecs = f.cls ? "vec_" : "", name = `${vecs}${this.opName(f)}`; n = this.top(this.taken.has(name) && f.owner?.path.length ? `${f.owner.path.at(-1).replace(/^@.*/, "")}_${name}`.replace(/^_/, "") : name); this.names.set(f, n); } this.enqueue(f, n); return n; }
    if (!n) { const s = this.space(f.owner?.path || []); let k = this.clean(f.c ? f.name.replace(/(\w)__(?:[\dQ]|C?F).*$/, "$1") : this.opName(f)), i = 2; if (KEYWORDS.includes(k)) k += "_"; const base = k; while (s.rows.has(k)) k = `${base}_${i++}`; if (!this.gone.has(f.one || f)) s.rows.set(k, `static ${this.symbol(f)} ${this.sign(f.t, f, isVec(cls(f.cls || { path: [] })) ? { k: "ptr", to: this.vecType() } : null, true)}`); n = `${s.lua}.${k}`; this.names.set(f, n); } return n;
  }
  /** The functions of a namespace of the game, together. */
  space(path) { const said_ = path.map((p) => p.replace(/[^\w]/g, "_")).join("::") || "C"; let s = this.spaces.get(said_); if (!s) { s = { said: said_, lua: this.top(said_ === "MR" ? "mr" : path.length ? path.at(-1) : "C"), rows: new Map() }; this.spaces.set(said_, s); } return s; }
  enqueue(f, name) { if (this.doing.has(f) || (f.dtor && !this.does(f))) return; this.doing.set(f, name); this.todo.push({ f, name }); }
  /** A function in assembly, for the places where the game jumps into it: it works on the registers the game leaves. */
  rawOf(f) { return (f.rawForm ||= { ...f, raw: true, one: f, forms: null, asked: true }); }
  implicit(d) { const c = this.use(d), had = c.names.get("construct"); if (had) return; const f = { d: "fn", implicit: true, ctor: true, name: "()", cls: d, t: { k: "fn", ret: T.void, params: [] }, params: [], file: d.file, line: d.line, at: d.at, inits: [] }; c.names.set("construct", f); c.used.set("construct", f); this.code = true; this.enqueue(f, "construct"); }
  treeOf(f) { if (f.implicit) return null; if (f.one) return this.treeOf(f.one); if (!f.tree && !f.error) { const n = this.cxx.notes.length; this.cxx.body(f); if (this.cxx.notes.length > n) f.trouble = this.cxx.notes.splice(n); } return f.tree || null; }

  // ---- What a class needs when it is made
  /** Whether a function does more than nothing. */
  does(f) { if (!f.cut && !f.from?.m) return true; const t = this.treeOf(f); if (!t) return true; if (t.k !== "block" || t.list.some((s) => s.k !== "empty") || f.inits?.length) return true; return f.ctor ? this.work(f.cls) === "work" : false; }
  work(d) { let r = this.works.get(d); if (r) return r; this.works.set(d, "none"); const ctors = (d.scope?.own("()") || []).filter((f) => f.d === "fn"), c = ctors.find((f) => f.params.every((p) => p.def)); r = ctors.length && !c ? "none" : c && !c.cut && !c.from?.m ? "work" : c && (() => { const t = this.treeOf(c); return !t || t.k !== "block" || t.list.length > 0 || c.inits?.length > 0; })() ? "work" : this.needs(d); this.works.set(d, r); return r; }
  needs(d) { let r = layout(d).slots.length ? "tie" : "none"; if (d.bases.some((b) => this.work(b.d) === "work")) return "work"; for (const m of d.members) if (m.k === "var" && !m.v.static) { let t = m.v.t; while (t.k === "arr") t = t.of; if (t.k === "cls" && !isVec(t) && this.work(t.d) !== "none") return "work"; } return r; }
  builds(d) { return (d.scope?.own("()") || []).some((f) => f.d === "tmpl" || (f.d === "fn" && (f.t.params.length > 0 || this.does(f)))) || this.work(d) === "work" || d.bases.some((b) => this.builds(b.d)); }
  dtorOf(d) { const f = d.scope?.own("~")?.find((x) => x.d === "fn"); if (f) return f; for (const b of d.bases) { const r = this.dtorOf(b.d); if (r) return r; } return null; }

  // ---- Variables outside the functions
  functionText(f) { const was = f.asked; f.asked = true; if (!was && f.modes?.some((m, i) => m && !isVec(f.t.params[i].to))) { f.modes = null; this.restart = true; } if (!was) f.modes = null; return super.functionText(f); }
  global(d, at) {
    let g = this.globals.get(d); if (!g) { g = this.newGlobal(d, at); } if (!g) return V("nil", P.lit, value(d.t)); if (!g.plainNumber) this.code = true; const t = d.t.k === "ref" ? d.t.to : d.t;
    if (g.mode === "obj") return V(g.lua, P.pre, t, { at: () => g.lua, sure: true, fixed: true, set: t.k === "cls" ? (x) => `cpp.copy(${g.lua}, ${x})` : undefined }); if (g.mode === "ptr") return this.through(g.lua, t); if (g.plainNumber) return V(g.lua, P.pre, t, { n: d.v, fixed: true, keep: () => { d.box = true; this.restart = true; return g.lua; } }); return V(g.lua, P.pre, t, { fixed: !!t.c, set: (x) => `${g.lua} = ${x}`, at: () => { d.box = true; this.restart = true; return g.lua; } });
  }
  newGlobal(d, at) {
    const t = d.t, far = (x) => (x.k === "cls" && !isVec(x)) || x.k === "arr" || (x.k === "mptr" && x.to.k === "fn"), here = d.defined || (d.static && !d.cls) || (d.init && !d.extern) || (d.static && d.cls && this.mine(d.cls.file) && !this.symbols?.has(symbolOf(d)));
    const name = d.cls ? `${this.clean(d.cls.path.at(-1))}_${d.name}` : d.name; if (!here) {
      const s = d.address ? this.nearest(d.address) || d.address >>> 0 : this.listed(symbolOf(d)); if (typeof s === "string" && !d.address && this.symbols && !this.has(s)) { this.problem(`The game has nothing called "${s}"`, at || d.at); return null; } if (d.v !== undefined && d.v !== null) return null; const g = { lua: this.top(name), mode: far(value(t)) ? "obj" : "ptr" }; this.globals.set(d, g); const u = value(t); this.sized(u); this.gameVars.push({ d, text: `local ${g.lua} = cpp.cast("${this.say(ptr(u.k === "arr" ? u.of : u))}", ${typeof s === "string" ? `kamek.address("${s}")` : hex(s)})` }); return g; }
    if (d.v !== undefined && d.v !== null && t.c && this.simpleNumber(t) && !d.box) { const g = { lua: this.top(name), mode: "plain", plainNumber: true }; this.globals.set(d, g); this.vars.push({ d, text: `local ${g.lua} = ${t.k === "b" && t.n === "bool" ? !!d.v : number(d.v, t)}`, constant: true }); return g; }
    const g = { lua: this.top(name), mode: far(t) ? "obj" : d.box || t.k === "ref" ? "ptr" : "plain" }; this.globals.set(d, g); if (d.static && d.block && !this.still_(d)) { g.guard = this.top(`${g.lua}Made`); d.later = true; this.vars.push({ d, text: `local ${g.lua}, ${g.guard}` }); return g; } d.later = false; this.todo.push({ g, v: d }); return g;
  }
  simpleNumber(t) { return t.k === "enum" || (t.k === "b" && t.n !== "void"); }
  /** Whether what a variable begins with is known without running anything. */
  still_(d) { const ok = (e) => !e || this.cxx.constant(e) !== null || e.k === "str" || (e.k === "list" && e.items.every(ok)) || (e.k === "paren" && ok(e.e)); const u = value(d.t); return ok(d.init) && (d.args || []).every(ok) && !(u.k === "cls" && !isVec(u) && this.work(u.d) === "work") && !(d.args?.length && u.k === "cls" && !isVec(u)); }
  /** The line that gives a variable its first value. */
  startOf(d, g) {
    const t = d.t, at = d.at; if (t.k === "arr") { this.line(`${g.lua} = ${this.listOf(d, "static", at)}`); return; } if (t.k === "cls" && !isVec(t)) { this.hint = g.lua; if (d.init && d.init.k !== "list") { const v = this.ev(d.init); this.line(`${g.lua} = ${this.make(t, [v.t.k === "cls" ? { ...v, temp: false } : v], { how: "static", at }).s}`); } else this.line(`${g.lua} = ${this.make(t, d.init ? [] : this.several((d.args || []).map((x) => () => this.ev(x))), { how: "static", at, list: d.init ? this.tableOf(d.init, t, at) : null }).s}`); return; }
    const e = d.init || d.args?.[0]; if (t.k === "ref") { const v = this.ev(e); this.line(`${g.lua} = ${this.place(v)}`); return; } if (t.k === "mptr") { this.line(`${g.lua} = cpp.static("s32[3]")`); if (e) this.line(`cpp.copy(${g.lua}, ${this.conv(this.ev(e), t).s}, 3)`); return; } const v = d.init?.k === "list" || (isVec(t) && d.args?.length > 1) ? this.vecOf((d.init?.items || d.args).map((x) => this.ev(x)), at) : e ? this.cut(this.conv(this.ev(e), t, { at })) : this.zero(plain(t)); this.line(g.mode === "ptr" ? `${g.lua} = cpp.static("${this.say(plain(t))}"${v.s === "nil" || v.n === 0 ? "" : `, ${v.s}`})` : `${g.lua} = ${v.s}`);
  }
  /** What is written outside the functions. code: it needs some of them, or a class with functions of its own, so it has to come after. */
  topLevel(f, at) { const was = [this.o, this.scopes, this.fn, this.code, this.touched]; this.touched = new Set(); this.o = []; this.scopes = [new Set()]; this.fn = { f: { t: { k: "fn", ret: T.void, params: [] }, params: [], file: at?.file, line: at?.line }, vars: new Map(), flow: [], labels: new Set(), all: new Set() }; this.code = false; try { f(); const own = [...this.touched].some((d) => d.complete && !this.gameClass(d) && !isVec(cls(d)) && (layout(d).slots.length || this.builds(d))); return { lines: this.o, code: this.code || own }; } finally { [this.o, this.scopes, this.fn, this.code, this.touched] = was; } }
  writeGlobal(d, g) { const { lines, code: late } = this.topLevel(() => this.startOf(d, g), d.at), notes = d.at ? (d.at.c || []).filter((c) => c.own).flatMap((c) => commentLines(c.v)) : []; if (lines.length === 1 && !late) this.vars.push({ d, notes, text: `local ${lines[0]}` }); else { this.vars.push({ d, notes, text: `local ${g.lua}` }); this.starts.push({ d, lines }); } }

  // ---- Writing a function
  write({ f, name }) {
    const method = f.cls && !isVec(cls(f.cls)), tree = this.treeOf(f), inner = f.one || f; let names = [], lines; const raw = !!f.raw; const head = () => `function ${method ? `${this.use(f.cls).lua}${f.static ? "." : ":"}${name}` : name}(${[...(f.cls && !method && !f.static ? ["self"] : []), ...names].join(", ")})`;
    if (!tree && !f.implicit) { const m = f.trouble?.[0]?.message || f.error?.message || "its body was not found"; this.problem(`${this.titleOf(f)}: ${m}`, f.trouble?.[0] || f.at); this.settled = this.problems.length; names = f.params.map((p, i) => this.clean(p.name || `a${i + 1}`)); this.wrote.push({ f, head: head(), lines: [`error(${quote(`${this.titleOf(f)} was not translated: ${m}`)})`] }); return; }
    lines = this.written(f, () => { this.open(inner, tree); this.fn.gives = f.ctor && name !== "construct" ? "self" : null; names = raw ? [] : f.dtor ? ["flag"] : this.parameters(inner); if (f.dtor) this.scopes[0].add("flag"); if (tree) this.early(tree); if (f.ctor) this.constructor_(f); if (tree) { if (tree.k === "asm") this.assemblyOf(f, tree); else { this.statements(tree.list); this.comments(tree.end); } } if (f.dtor) this.destructor_(f); if (this.fn.gives && !/^return\b/.test(this.o.at(-1) || "")) this.line("return self"); return this.close(this.o); });
    if (raw && inner.asCode) { this.wrote.push({ f, head: `${name} = ${this.codeOf(inner, f.exit)}`, lines: null }); return; } this.wrote.push({ f, head: head(), lines });
  }
  /** A function in assembly: as lines of Lua, and when some of it has no way there, as the code it is. */
  assemblyOf(f, tree) {
    const inner = f.one || f; if (inner.asCode === undefined) { const n = this.problems.length; this.wholeAssembly(f, tree); if (this.problems.length === n) return; const t = this.codeText(inner, tree); if (t) { inner.asCode = t; this.restart = true; } else inner.asCode = null; return; }
    if (!inner.asCode) { this.wholeAssembly(f, tree); return; } if (f.raw) return; const self = inner.cls && !inner.static ? ptr(cls(inner.cls)) : null, names = [...(self ? ["self"] : []), ...inner.params.map((p) => this.fn.vars.get(p)?.lua || this.clean(p.name))]; this.line(`${isVoid(inner.t.ret) ? "" : "return "}${this.lib("kamek")}.run(${this.codeOf(inner)}, "${this.sign(inner.t, inner, self, true)}"${names.map((n) => `, ${n}`).join("")})`);
  }
  codeOf(f, exit = null) { const l = f.asCode.map((x) => x), last = l.findLastIndex((x) => x.trim() === "blr"); if (exit && last >= 0) l[last] = `  b ${exit.replace(/"/g, "")}`; return `${this.lib("kamek")}.code([[\n${l.join("\n")}\n]])`; }
  constructor_(f) {
    const d = f.cls, l = layout(d); for (const [i, b] of d.bases.entries()) { const x = f.inits?.find((y) => y.base === b.d), at = i && l.bases[i].at ? `cpp.cast("${this.say(ptr(cls(b.d)))}", cpp.cast("u8*", self) + ${l.bases[i].at})` : "self"; if (x) this.construct(at, cls(b.d), this.several(x.args.map((y) => () => this.ev(y))), x.at); else if (this.work(b.d) === "work") this.construct(at, cls(b.d), [], f.at); }
    if (l.slots.length) { for (const x of l.slots) if (x.cls === d && this.absent(x)) this.nameOf(x); this.line(`cpp.tie(self, ${this.use(d).lua})`); } for (const o of l.others) { const n = this.other(d, o); if (n) this.line(`cpp.tie(cpp.cast("${this.say(ptr(cls(o.d)))}", cpp.cast("u8*", self) + ${o.at}), ${n})`); }
    for (const m of d.members) { if (m.k !== "var" || m.v.static) continue; const v = m.v, x = f.inits?.find((y) => (y.field ? y.field === v || y.field.real === v || y.field.within?.[0] === v : y.name === v.name)), t = v.t; if (x) { const o = this.field(this.self(), x.field || v, x.at); if (t.k === "ref") { this.line(`${o.q || o.s} = ${this.place(this.ev(x.args[0]))}`); continue; } if (o.t.k === "arr" || (!x.args.length && o.t.k !== "cls")) { if (o.set && o.t.k !== "arr") this.assign(o, this.zero(plain(o.t)), x.at); continue; } const vs = this.several(x.args.map((y) => () => this.ev(y))); if (o.t.k === "cls" && !isVec(o.t)) this.construct(o.s, o.t, vs, x.at); else this.line(o.set(isVec(o.t) ? this.vecOf(vs, x.at).s : this.conv(vs[0], o.t, { mem: true, at: x.at }).s)); continue; }
      let u = t; while (u.k === "arr") u = u.of; if (!v.name || u.k !== "cls" || isVec(u) || this.work(u.d) === "none") continue; const o = this.field(this.self(), v, f.at); if (t.k === "arr") this.eachMade(u === t.of ? o.s : `cpp.cast("${this.say(ptr(u))}", ${o.s})`, num(this.count(t), T.int), u.d); else this.construct(o.s, u, [], f.at); }
  }
  /** The table of a class it comes from after the first: functions that find the whole object again and go on there. */
  other(d, o) {
    const c = this.use(d), had = (c.others ||= new Map()).get(o.at); if (had !== undefined) return had; const from = layout(o.d).slots, changed = o.slots.map((f, i) => [f, from[i]]).filter(([f, was]) => f !== was && this.owned(f)); if (!changed.length) { c.others.set(o.at, null); return null; }
    const base = this.use(o.d), lua = this.top(`${c.lua}As${base.lua}`); c.others.set(o.at, lua); c.second = [...(c.second || []), `local ${lua} = cpp.class("${lua} : ${this.shown(o.d)}", ${hex(layout(o.d).size)})`];
    for (const [f, was] of changed) { const n = this.nameOf(was), to = this.nameOf(f), names = f.dtor ? ["flag"] : f.params.map((p, i) => this.clean(p.name || `a${i + 1}`)); this.wrote.push({ f, head: `function ${lua}:${n}(${names.join(", ")})`, lines: [`${f.t.ret && f.t.ret.k === "b" && f.t.ret.n === "void" || f.dtor ? "" : "return "}${this.use(f.cls).lua}.${to}(${[`cpp.cast("${this.shown(d)}*", cpp.cast("u8*", self) - ${o.at})`, ...names].join(", ")})`], second: true }); } return lua;
  }
  destructor_(f) { let b = f.cls.bases[0], x = b && this.dtorOf(b.d); while (x && this.owned(x) && !this.does(x)) { b = x.cls.bases[0]; x = b && this.dtorOf(b.d); } if (x && this.does(x) && !x.pure && (this.owned(x) || this.has(this.symbol(x)))) this.line(`${this.use(x.cls).lua}.${this.nameOf(x)}(self, 0)`); this.line('if flag > 0 then cpp.delete(cpp.cast("u8*", self)) end'); }
  titleOf(f) { return [...(f.owner?.path || []), f.ctor ? f.cls.name : f.dtor ? `~${f.cls.name}` : f.name].map((p) => String(p).replace(/^@unnamed.*/, "")).filter(Boolean).join("::"); }

  // ---- What Kamek changes
  /** The place a hook is about: { text } for a script, { v } when it has to be worked out. */
  placeOf(e) {
    const n = this.cxx.constant(e); if (n !== null) { const a = n >>> 0, s = this.nearest(a); return s ? `"${s}"` : hex(a); }
    const near = (s) => { const m = /^(.*?)([+-]0x[\dA-F]+)?$/.exec(s); return { name: m[1], off: m[2] ? Number(m[2].slice(1)) * (m[2][0] === "-" ? -1 : 1) : 0 }; }, sum = (x) => { x = strip(x); if (x.k === "cast") return sum(x.e); const c = this.cxx.constant(x); if (c !== null) return { off: c }; if (x.k === "un" && x.op === "&") { const y = strip(x.a); if (y.k === "name") return sum(y); if (y.k === "index") { const a = sum(y.a), i = this.cxx.constant(y.i); return a?.name && i !== null ? { name: a.name, off: a.off + i } : null; } } if (x.k === "name") { const d = x.decls[0]; if (d.d === "fn") return this.owned(d) ? null : near(this.symbol(d)); if (d.d === "var" && !d.defined) { const s = d.address ? this.nearest(d.address) : this.listed(symbolOf(d)); return s ? near(s) : null; } return null; } if (x.k === "bin" && (x.op === "+" || x.op === "-")) { const a = sum(x.a), b = sum(x.b); if (!a || !b || (a.name && b.name)) return null; return { name: a.name || b.name, off: a.off + (x.op === "-" ? -b.off : b.off) }; } return null; };
    const r = sum(e); if (!r?.name) return null; if (this.symbols && !this.symbols.has(r.name)) this.problem(`The game has nothing called "${r.name}"`, e.at); return `"${r.name}${r.off ? `${r.off < 0 ? "-" : "+"}${hex(Math.abs(r.off))}` : ""}"`;
  }
  /** The function a hook leads to. */
  targetOf(e) { e = strip(e); while (e.k === "cast" || (e.k === "un" && e.op === "&")) e = strip(e.k === "cast" ? e.e : e.a); if (e.k !== "name" || !["fn", "tmpl"].includes(e.decls[0].d)) return null; let f = e.decls.find((x) => x.d === "fn"); if (!f && e.targs) f = this.cxx.fnOf(e.decls[0], e.targs); return f; }
  hook(h) {
    if (!h.trees) return; let how = h.how, trees = h.trees; const raw = /^kmHook[0-4]$/.test(how) && this.cxx.constant(trees[0]), size = raw !== false && trees[1] ? ["", "Pointer", "32", "16", "8"][this.cxx.constant(trees[1])] : ""; if (raw !== false) [how, trees] = { 1: [`kmWrite${size}`, trees.slice(2)], 2: [`kmCondWrite${size}`, [trees[2], trees[4], trees[3]]], 3: ["kmBranch", trees.slice(1)], 4: ["kmCall", trees.slice(1)], 5: ["kmPatchExitPoint", trees.slice(1)] }[raw] || [how, trees];
    const [a, b, c] = trees, bad = (m) => this.problem(`${how}: ${m}`, h.at); if (how === "kmPatchExitPoint") { if (!this.led.has(this.targetOf(a))) bad("nothing leads to this function, so it ends where it was called"); return; }
    const place = a && this.placeOf(a); if (!place) return bad("the place it changes is not known"); const m = /^km(Cond)?Write(Pointer|32|16|8|Float|Nop)$/.exec(how);
    if (how === "kmBranch" || how === "kmCall" || m?.[2] === "Pointer") {
      const to = m?.[1] ? c : b, f = this.targetOf(to); const verb = m ? "pointer" : how === "kmCall" ? "call" : "branch", end = (f && this.exits.get(f)) || (!m && c), exit = end && this.cxx.constant(end) !== 0 ? this.placeOf(end) : null; if (end && !exit && this.cxx.constant(end) !== 0) return bad("where the game goes on is not known"); if (f && !f.asm && this.owned(f)) this.led.add(f); const more = exit && !m ? `, ${exit}` : "";
      if (f?.asm && f.cut) { this.led.add(f); const r = this.rawOf(f); r.exit = exit; const t = this.functionText(r).s; this.line(f.asCode ? `kamek.${verb}(${place}, ${t})` : `kamek.${verb}(${place}, "()", ${t}${more})`); return; } if (f && this.owned(f)) { const t = this.functionText(f), self = f.cls && !f.static ? ptr(cls(f.cls)) : null; this.line(`kamek.${verb}(${place}, "${this.sign(f.t, f, self)}", ${t.s}${more})`); return; }
      if (m) { this.line(`kamek.write32(${place}, ${f ? `kamek.address("${this.symbol(f)}")` : this.conv(this.ev(to), T.ulong, { mem: true }).s})`); return; } const far = f ? `"${this.symbol(f)}"` : this.placeOf(to); if (!far) return bad("where it leads is not known"); this.line(`kamek.${verb}(${place}, kamek.address(${far}))`); return;
    }
    if (m) { if (m[2] === "Nop") { this.line(`kamek.nop(${place})`); return; } const v = m[1] ? c : b, n = this.cxx.constant(v), text = (x, k) => (k !== null ? (m[2] === "Float" ? number(k, T.float) : hex(k < 0 ? k >>> 0 : k)) : this.conv(this.ev(x), T.ulong, { mem: true }).s), size = m[2] === "Float" ? "Float" : m[2]; this.line(`kamek.write${size}(${place}, ${text(v, n)}${m[1] ? `, ${text(b, this.cxx.constant(b))}` : ""})`); return; } bad("there is no way to do this from a script");
  }

  // ---- The objects a module gives to the levels
  objectsOf(m) {
    const data = dataOf(m); for (const k of NATIVE_DATA) for (const r of data[k] || []) {
      const text = String(r.Function || "").trim().replace(/^&/, ""), at = { file: `${m.name}/ModuleInfo.json`, line: 1 }, made = /^createExtActor\s*<(.+)>$/.exec(text), c = this.cxx, was = [c.toks, c.i, c.scope]; let maker = null; c.toks = lex(`${made ? made[1] : text};`, "ModuleInfo.json"); c.i = 0; c.scope = c.root;
      try { if (made) { const t = c.typeId(); if (t.k === "cls" && t.d.complete) maker = this.maker(t); } else { const e = c.unary(), f = this.targetOf(e); if (f) maker = this.owned(f) ? this.functionText(f).s : `function(name) return ${f.cls ? this.functionText(f).s : this.nameOf(f)}(name) end`; } } catch (e) { if (!(e instanceof CxxError)) throw e; this.problem(`${r.Name}: ${e.message}`, at); continue; } finally { [c.toks, c.i, c.scope] = was; } if (!maker) { this.problem(`${r.Name}: "${r.Function}" is not known`, at); continue; } this.objects.push(`cpp.object("${r.Name}", ${maker})`);
    }
  }
  /** new T(pName): the class itself, when its constructor is the one cpp.object runs. */
  maker(t) { const c = this.use(t.d), n = V("name", P.pre, { k: "ptr", to: { ...T.char, c: true } }, { fixed: true }), v = this.make(t, [n], { how: "new" }); return v.s === `cpp.new(${c.lua}, name)` ? c.lua : `function(name) return ${v.s} end`; }

  // ---- All of it
  run() {
    for (this.passes = 1; this.passes < 14; this.passes++) { this.begin(); this.pass_(); if (!this.restart) break; } return { text: this.text(), problems: this.report(), functions: this.wrote.length, classes: [...this.classes.values()].filter((c) => !c.game).length, hooks: this.hooks.reduce((n, h) => n + h.lines.length, 0), objects: this.objects.length };
  }
  from(path) { return !this.skipped.has(path) && !!this.read.ownerOf(path); }
  pass_() {
    const c = this.cxx, whole = (path) => this.chosen.has(this.read.ownerOf(path)) && !this.skipped.has(path); const r = this.topLevel(() => { for (const m of this.chosen) this.objectsOf(m); }); void r;
    this.led = new Set(); this.exits = new Map(); for (const h of c.kamek) if (h.trees && (h.how === "kmPatchExitPoint" || (h.how === "kmHook2" && c.constant(h.trees[0]) === 5))) { const [a, b] = h.trees.slice(-2), f = this.targetOf(a); if (f) this.exits.set(f, b); }
    for (const h of c.kamek) if (this.from(h.file)) { const { lines } = this.topLevel(() => { this.comments({ c: (h.at.c || []).filter((x) => x.own) }); this.hook(h); for (const x of h.next?.c || []) if (!x.own) this.comment(x); }, h.at); if (lines.length) this.hooks.push({ h, lines }); }
    const all = new Set([...c.fns, ...c.classes.flatMap((d) => d.members.filter((m) => m.k === "fn").map((m) => m.f))]); for (const f of all) if (f.cut && !f.header && whole(f.file) && !f.tmpl && !f.asm) this.nameOf(f); for (const v of c.vars) if (v.defined && whole(v.unit || v.file) && this.mine(v.file) && v.t.k === "cls" && !isVec(v.t) && this.work(v.t.d) === "work") this.global(v);
    const work = () => { for (let i = 0; i < 20000 && this.todo.length; i++) { const x = this.todo.shift(); if (x.v) this.writeGlobal(x.v, x.g); else this.write(x); } }; work(); for (const f of all) if (f.asm && f.cut && whole(f.file) && !this.doing.has(f) && !this.doing.has(f.rawForm)) this.nameOf(f); work();
  }
  report() { const seen = new Set(), out = []; for (const n of [...this.cxx.notes.filter((x) => this.from(x.file)), ...[...(this.read.missing || [])].map(([n, at]) => ({ message: `The file "${n}" was not found`, ...at })), ...this.problems]) { const k = `${n.file}:${n.line}:${n.message}`; if (!seen.has(k)) { seen.add(k); out.push({ message: n.message, file: this.short(n.file), line: n.line }); } } return out; }
  short(path) { const m = path && this.read.ownerOf(path); return m ? path.slice((m.dir || m.name).length + 1) : (path || "").replace(/^.*\/include\//, ""); }
  order() { if (!this.unitAt) { this.unitAt = new Map(); this.read.units.forEach((u, i) => this.unitAt.set(u.path, i)); } return (f, line = 0, serial = 0) => [this.unitAt.get(f) ?? (this.mine(f) ? 5000 : 9000), f || "", line, serial]; }
  text() {
    const out = [], place = this.order(), before = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return 0; }, say = (s = "") => out.push(s), names = [...this.chosen].map((m) => m.name), table = (rows) => rows.map(([k, v]) => `  ${/^[A-Za-z_]\w*$/.test(k) ? k : `["${k}"]`} = ${quote(v)},`), title = (s) => { say(); say(`-- ${s}`); };
    say(`-- ${names.join(", ")}, from C++.`); for (const m of this.chosen) { const about = String(m.info.Description || "").replace(/\s+/g, " ").trim(); if (/\w/.test(about)) say(`-- ${about}`); } const authors = [...new Set([...this.chosen].flatMap((m) => [m.info.Author].flat()).filter(Boolean))]; if (authors.length) say(`-- By ${authors.join(", ")}.`); say("mod {}");
    if (this.helps.size) say(); for (const h of Object.keys(HELPERS)) if (this.helps.has(h)) say(HELPERS[h]);
    const list = [...this.classes.values()], cl = (c) => { const d = c.d, base = d.bases[0] && !isVec(cls(d.bases[0].d)) ? ` : ${this.shown(d.bases[0].d)}` : "", rows = [...c.rows], at = (v) => { const m = /@(0x[\dA-F]+)(?::(\d+))?/.exec(v); return m && !/^\w*\s*virtual|\(/.test(v) ? parseInt(m[1]) * 64 - (+m[2] || 0) : Infinity; }, sorted = rows.map((r, i) => [r, r[0] === "__vt" ? -1 : at(r[1]), i]).sort((a, b) => (a[1] === b[1] ? a[2] - b[2] : a[1] - b[1])).map((r) => r[0]); say(`local ${c.lua} = cpp.class("${this.shown(d)}${base}"${d.complete ? `, ${hex(layout(d).size)}` : sorted.length ? ", 0" : ""}${sorted.length ? ", {" : ")"}`); if (sorted.length) { for (const l of table(sorted)) say(l); say("})"); } };
    const seconds = () => { for (const c of list) for (const l of c.second || []) say(l); };
    const game = list.filter((c) => c.game), own = list.filter((c) => !c.game); if (this.spaces.size) { title("The functions of the game used here."); for (const s of [...this.spaces.values()].sort((a, b) => (a.said < b.said ? -1 : 1))) if (s.rows.size) { say(`local ${s.lua} = cpp.class("${s.said}", 0, {`); for (const l of table([...s.rows].sort((a, b) => (a[0].toLowerCase() < b[0].toLowerCase() ? -1 : 1)))) say(l); say("})"); } }
    if (game.length) { title("The classes of the game, with the members used here."); game.forEach(cl); } if (own.length) { title("The classes of this script."); own.forEach(cl); seconds(); } if (this.gameVars.length) { title("What the game keeps in memory."); for (const v of this.gameVars) say(v.text); }
    const vars = this.vars.map((v) => [v, place(v.d.file, v.d.line || v.d.where?.line || v.d.at?.line || 0, v.d.serial)]).sort((a, b) => before(a[1], b[1])).map((x) => x[0]); if (vars.length) { say(); for (const v of vars) { for (const n of v.notes || []) say(`-- ${n}`); say(v.text); } }
    if (this.lost.length) { title("What these scripts need and the game does not have."); this.lost.forEach(say); }
    let file = null; for (const w of this.wrote.map((x) => [x, place(x.f.file, x.f.line || 0, x.f.serial || 0)]).sort((a, b) => before(a[1], b[1])).map((x) => x[0])) { if (w.f.file !== file) { file = w.f.file; say(); say(`-- ${"-".repeat(4)} ${this.short(file)}`); } say(); for (const c of (!w.second && w.f.at?.c) || []) if (c.own) for (const l of commentLines(c.v)) say(l ? `-- ${l}` : "--"); say(w.head); if (!w.lines) continue; for (const l of w.lines) for (const x of l.split("\n")) say(x ? `  ${x}` : ""); say("end"); }
    const starts = this.starts.map((s) => [s, place(s.d.unit || s.d.file, s.d.definedAt?.line || s.d.line || 0, s.d.serial)]).sort((a, b) => before(a[1], b[1])).map((x) => x[0]); if (starts.length) { title("What is made when the game starts."); for (const s of starts) for (const l of s.lines) say(l); }
    if (this.objects.length) { title("The objects the levels can have."); for (const x of this.objects) say(x); } if (this.hooks.length) { let at = null; for (const { h, lines } of this.hooks) { if (h.file !== at) { at = h.file; title(`What changes in the game: ${this.short(at)}`); } for (const l of lines) say(l); } } return `${out.join("\n").replace(/\n{3,}/g, "\n\n")}\n`;
  }
}
/** → { text, problems: [{ message, file, line }], functions, classes, hooks, objects } */
export const convert = (read, options) => new Writer(read, options).run();
export { memberOf, key, code, same, isInt, decay, sizeOf, baseAt };

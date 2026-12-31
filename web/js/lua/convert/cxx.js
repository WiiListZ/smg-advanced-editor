// Reads the words of C++ into declarations and trees. Every name is looked up while it is read: only so can
// a type be told from a value. Templates stay words until someone uses them with real types.
import { CxxError, number, unquote } from "./lex.js";
import { T, ptr, ref, arr, konst, cls, plain, value, key, code, sizeOf, alignOf, layout, same, isInt, isReal } from "./types.js";

const SPEC = new Set("static extern inline virtual explicit friend register typedef mutable const volatile unsigned signed char short int long float double void bool wchar_t __wchar_t class struct union enum typename __attribute__ __declspec asm __restrict restrict _Bool constexpr auto".split(" "));
const RANK = { "||": 1, "&&": 2, "|": 3, "^": 4, "&": 5, "==": 6, "!=": 6, "<": 7, ">": 7, "<=": 7, ">=": 7, "<<": 8, ">>": 8, "+": 9, "-": 9, "*": 10, "/": 10, "%": 10, ".*": 11, "->*": 11 };
const ASSIGN = new Set(["=", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<=", ">>="]);
let serial = 0;
export class Scope {
  constructor(k, name, up, d = null) { this.k = k; this.name = name; this.up = up; this.d = d; this.names = new Map(); this.using = []; this.path = name === null || k === "block" || k === "tmpl" ? up?.path || [] : [...(up?.path || []), name].filter((x) => x !== ""); }
  own(n) { return this.names.get(n); }
  add(n, d) { const l = this.names.get(n); if (l) l.push(d); else this.names.set(n, [d]); }
}
/** The base, the members and whatever is in a class under a name, the nearest first. */
export function memberOf(d, n) { const s = d.scope?.own(n); if (s) return s; for (const b of d.bases) { const r = memberOf(b.d, n); if (r) return r; } return null; }

export class Cxx {
  constructor() { this.root = new Scope("ns", null, null); this.classes = []; this.vars = []; this.fns = []; this.kamek = []; this.notes = []; this.toks = []; this.i = 0; this.scope = this.root; this.file = ""; this.local = []; this.waiting = []; for (const n of ["__builtin_va_list"]) this.root.add(n, { d: "type", t: ptr(T.char) }); }
  fail(message, t = this.toks[Math.min(this.i, this.toks.length - 1)]) { throw new CxxError(message, { file: t?.file || this.file, line: t?.line || 1 }); }
  note(message, at) { this.notes.push({ message, file: at?.file || this.file, line: at?.line || 1 }); }
  get t() { return this.toks[this.i] || END; }
  peek(n = 1) { return this.toks[this.i + n] || END; }
  is(v) { return this.t.v === v && this.t.k !== "str" && this.t.k !== "chr"; }
  eat(v) { if (this.is(v)) { this.i++; return true; } return false; }
  want(v) { if (!this.eat(v)) this.fail(`"${v}" is needed before "${this.t.v}"`); }
  id() { if (this.t.k !== "id") this.fail(`A name is needed before "${this.t.v}"`); return this.toks[this.i++].v; }
  /** Goes over a pair of brackets and gives where what is inside begins and ends. */
  skip(open, close) { const from = this.i + 1; let depth = 0; for (; this.i < this.toks.length; this.i++) { const t = this.t; if (t.k !== "p") continue; if (t.v === open) depth++; else if (t.v === close && --depth === 0) { this.i++; return [from, this.i - 1]; } } this.fail(`"${open}" is never closed`, this.toks[from - 1]); }

  /** One file with everything it includes. own(file) says which ones are of the module itself. */
  unit(toks, file) {
    this.toks = toks; this.i = 0; this.file = file; this.scope = this.root; this.waiting = []; this.local = []; this.anonymous = [];
    while (this.i < toks.length) this.outer();
    const bodies = this.waiting; this.waiting = []; for (const f of bodies) this.body(f); // everything is known now
    for (const [s, n, d] of this.local) { const l = s.names.get(n); if (l) { l.splice(l.indexOf(d), 1); if (!l.length) s.names.delete(n); } } for (const [s, u] of this.anonymous) s.using.splice(s.using.indexOf(u), 1);
  }
  outer() {
    const at = this.i; try { this.external(); if (this.i === at) this.fail(`"${this.t.v}" is not expected here`); }
    catch (e) { if (!(e instanceof CxxError)) throw e; this.note(e.message, e.at); this.recover(at); }
  }
  recover(at) { this.i = Math.max(this.i, at); let depth = 0; for (this.i = at; this.i < this.toks.length; this.i++) { const v = this.t.v; if (this.t.k !== "p") continue; if (v === "{" || v === "(") depth++; else if (v === "}" || v === ")") { if (!depth) return; depth--; if (!depth && v === "}") { this.i++; this.eat(";"); return; } } else if (v === ";" && !depth) { this.i++; return; } } }
  mine(path) { return !/\.h(pp|xx)?$/i.test(path); }

  // ---- Outside the functions
  external() {
    const t = this.t; if (this.eat(";")) return;
    if (t.k === "id") {
      if (t.v === "namespace") return this.namespace(); if (t.v === "using") return this.using(); if (t.v === "template") return this.template(); if (/^km[A-Z]\w+$/.test(t.v) && this.peek().v === "(") return this.hook();
      if (t.v === "extern" && this.peek().k === "str") { this.i += 2; const was = this.linkC; this.linkC = true; if (this.eat("{")) { while (!this.is("}")) { if (this.i >= this.toks.length) this.fail('"}" is missing'); this.outer(); } this.i++; } else this.external(); this.linkC = was; return; }
      if (t.v === "asm" && this.peek().v === "(") { this.i++; this.skip("(", ")"); this.eat(";"); return; } if (t.v === "static_assert" || t.v === "_Static_assert") { this.i++; this.skip("(", ")"); this.eat(";"); return; }
    }
    this.declaration();
  }
  namespace() {
    this.i++; let name = ""; if (this.t.k === "id") name = this.id(); if (this.eat("=")) { const l = this.name(); this.scope.add(name, l.decls[0]); this.want(";"); return; } let s;
    if (!name) { const file = this.t.file.split("/").pop().replace(/\W/g, "_"), n = `@unnamed@${file}@`; s = this.scope.own(n)?.[0]?.scope; if (!s) { s = new Scope("ns", n, this.scope); this.scope.add(n, { d: "ns", name: n, scope: s }); } if (!this.scope.using.includes(s)) { this.scope.using.push(s); if (this.mine(this.t.file)) this.anonymous.push([this.scope, s]); } }
    else { const found = this.scope.own(name)?.find((d) => d.d === "ns"); s = found?.scope; if (!s) { s = new Scope("ns", name, this.scope); this.scope.add(name, { d: "ns", name, scope: s }); } }
    this.want("{"); const was = this.scope; this.scope = s; while (!this.is("}")) { if (this.i >= this.toks.length) this.fail('"}" is missing'); this.outer(); } this.i++; this.scope = was;
  }
  using() {
    this.i++; if (this.eat("namespace")) { const n = this.name(), s = n.decls?.[0]?.scope; if (!s) this.fail("There is no such namespace"); if (!this.scope.using.includes(s)) { this.scope.using.push(s); if (this.mine(this.t.file) && this.scope.k === "ns") this.anonymous.push([this.scope, s]); } this.want(";"); return; }
    const n = this.name(); if (n.decls) for (const d of n.decls) this.scope.add(n.last, d); this.want(";");
  }
  /** Kamek's macros are read as they are written: one that has a function under it becomes that function and what leads there. */
  hook() { const first = this.i, at = this.t, how = this.id(), args = []; this.want("("); while (!this.is(")")) { const from = this.i; let depth = 0; while (this.i < this.toks.length) { const v = this.t.v; if (this.t.k === "p") { if (v === "(") depth++; else if (v === ")") { if (!depth) break; depth--; } else if (v === "," && !depth) break; } this.i++; } args.push([from, this.i]); this.eat(","); } this.i++; if (/Def/.test(how)) { this.hookedFunction(first, at, how, args); return; } const h = { how, at, args, scope: this.scope, toks: this.toks, file: at.file }; this.eat(";"); h.next = this.t; this.kamek.push(h); this.waiting.push(h); }

  hookedFunction(first, at, how, args) {
    const part = (k) => (args[k] ? this.toks.slice(...args[k]) : []), own = (v, k = "id") => ({ ...at, c: undefined, k, v }), call = /Call/.test(how), asm = /Asm/.test(how), from = call ? 1 : 2; let n = 1; while (this.lookup(`hook${n}`)) n++; const name = own(`hook${n}`), after = args.length > from + 1 ? this.toks.slice(args[from + 1][0], args.at(-1)[1]) : [];
    const kind = asm ? [own("asm"), own("void")] : part(from), written = [{ ...(kind[0] || own("void")), c: at.c }, ...kind.slice(1), name, own("(", "p"), ...(asm ? [] : after), own(")", "p")], comma = own(",", "p"), toks = [...part(0), comma, name, comma, ...(call ? [] : part(1)), own(";", "p"), own(";", "p")], a = part(0).length, exit = call ? 0 : part(1).length;
    this.toks.splice(first, this.i - first, ...written); this.i = first; const h = { how: call ? "kmCall" : "kmBranch", at: { ...at, c: undefined }, args: [[0, a], [a + 1, a + 2], ...(exit ? [[a + 3, a + 3 + exit]] : [])], scope: this.scope, toks, file: at.file }; this.kamek.push(h); this.waiting.push(h); this.declaration();
  }

  // ---- Templates
  template() {
    const start = this.t; this.i++; if (!this.is("<")) { const from = this.i; while (!this.is(";")) this.i++; this.i++; return; } this.i++; const params = []; // "template class X<f>;" asks for nothing
    while (!this.is(">")) { if (this.is("class") || this.is("typename")) { this.i++; const p = { type: true, name: this.t.k === "id" ? this.id() : `_${params.length}` }; if (this.eat("=")) { const f = this.i; this.typeId(); p.def = [f, this.i]; } params.push(p); } else { const s = this.specifiers(), n = this.declarator(s.t); const p = { type: false, name: n.name || `_${params.length}`, t: n.t }; if (this.eat("=")) { p.def = [this.i, 0]; this.additive(); p.def[1] = this.i; } params.push(p); } if (!this.eat(",")) break; } this.want(">");
    const from = this.i, d = { d: "tmpl", params, toks: this.toks, from, scope: this.scope, insts: new Map(), file: start.file, at: start, members: [] };
    if (this.is("template")) { this.template(); return; }
    if ((this.is("class") || this.is("struct") || this.is("union")) && this.peek().k === "id") {
      let j = this.i + 1; while (this.toks[j].v === "__attribute__" || this.toks[j].v === "__declspec") j += 1; const name = this.toks[j].v, special = this.toks[j + 1].v === "<"; d.kind = "class"; d.name = name;
      let depth = 0; for (; this.i < this.toks.length; this.i++) { const v = this.t.v; if (this.t.k !== "p") continue; if (v === "{") depth++; if (v === "}") depth--; if (v === ";" && !depth) break; } this.i++; d.to = this.i; d.whole = this.toks.slice(from, d.to).some((t) => t.v === "{");
      const old = this.scope.own(name)?.find((x) => x.d === "tmpl"); if (special) { const was = [this.i, this.scope]; this.i = j + 1; this.scope = new Scope("tmpl", null, this.scope); for (const p of params) if (p.type) this.scope.add(p.name, { d: "type", t: { k: "tp", name: p.name } }); const args = this.templateArgs(null); [this.i, this.scope] = was; if (old) (old.specials ||= []).push({ args, d }); return; }
      if (old) { if (d.whole && !old.whole) Object.assign(old, { params, toks: d.toks, from, to: d.to, whole: true, scope: d.scope }); return; } this.scope.add(name, d); return;
    }
    // A function, or a member of a class that is a template.
    let depth = 0, name = null, owner = null; for (let j = from; j < this.toks.length; j++) { const t = this.toks[j]; if (t.v === "<" && this.toks[j - 1]?.k === "id") { depth++; continue; } if (t.v === ">" && depth) { depth--; continue; } if (depth) continue; if (t.v === "(" && t.k === "p") { let k = j - 1; if (this.toks[j - 1].v === "operator" || this.toks[j - 1].k === "p") { while (this.toks[k].v !== "operator" && k > from) k--; name = `operator${this.toks.slice(k + 1, j).map((x) => x.v).join("")}`; if (name === "operator") { name = "operator()"; } } else { name = this.toks[k].v; if (this.toks[k - 1].v === "~") { name = `~${name}`; k--; } } if (this.toks[k - 1]?.v === "::") { let q = k - 2; if (this.toks[q].v === ">") { let n = 1; while (n && --q > from) { if (this.toks[q].v === ">") n++; if (this.toks[q].v === "<") n--; } q--; } owner = this.toks[q].v; if (this.toks[q - 1]?.v === "::") d.ownerPath = [this.toks[q - 2].v, owner]; } break; } if (t.v === ";" || t.v === "{" || t.v === "=") { name = this.toks[j - 1].v; if (this.toks[j - 2]?.v === "::") { let q = j - 3; if (this.toks[q].v === ">") { let n = 1; while (n && --q > from) { if (this.toks[q].v === ">") n++; if (this.toks[q].v === "<") n--; } q--; } owner = this.toks[q].v; } break; } }
    for (depth = 0; this.i < this.toks.length; this.i++) { const v = this.t.v; if (this.t.k !== "p") continue; if (v === "{") depth++; else if (v === "}" && --depth === 0) { this.i++; d.body = true; break; } else if (v === ";" && !depth) { this.i++; break; } } d.to = this.i; d.kind = "fn"; d.name = name;
    if (owner) { let c = null; for (let s = this.scope; s && !c; s = s.up) { c = s.own(owner)?.find((x) => x.d === "tmpl" || x.d === "class"); if (!c && d.ownerPath) { const ns = this.lookup(d.ownerPath[0], s)?.[0]; c = ns?.scope?.own(owner)?.find((x) => x.d === "tmpl"); } } if (c?.d === "tmpl") { c.members.push(d); for (const x of c.insts.values()) if (x.complete) this.memberFrom(x, d); return; } }
    if (!params.length) { const was = this.i; this.i = from; const all = this.scope.own(name)?.filter((x) => x.d === "tmpl") || []; try { this.declaration({ special: true, of: all[0] }); } finally { this.i = Math.max(this.i, was); } return; }
    if (this.scope.k === "class" && name === this.scope.d.name.replace(/<.*/, "")) name = d.name = "()"; // a constructor
    if (d.body || !this.scope.own(name)?.some((x) => x.d === "tmpl" && x.body && x.params.length === params.length && x.from === from)) this.scope.add(name, d);
  }
  templateArgs(params) {
    this.want("<"); const out = []; while (!this.is(">") && !this.is(">>")) { const p = params?.[out.length], from = this.i; let t = null; if (!p || p.type) t = this.maybe(() => { const x = this.typeId(); return this.is(",") || this.is(">") || this.is(">>") ? x : null; }); if (!t) { this.i = from; const e = this.additive(true), n = this.constant(e); t = n === null ? { k: "tp", name: "?" } : { k: "val", n: Number(n) }; } out.push(t); if (!this.eat(",")) break; }
    if (this.is(">>")) { this.toks[this.i] = { ...this.t, v: ">" }; } else this.want(">"); return out;
  }
  /** A template with real types in the place of its names. */
  classOf(d, args) {
    args = args.slice(0, d.params.length); while (args.length < d.params.length) { const p = d.params[args.length]; if (!p.def) this.fail(`${d.name} needs more types`); args.push(this.within(d, args, p.def[0], () => (p.type ? this.typeId() : { k: "val", n: this.constant(this.additive(true)) }))); }
    if (args.some(open)) return { k: "dep", d: { path: [...d.scope.path, d.name] }, tmpl: d, args }; const id = args.map(key).join(","); if (d.insts.has(id)) return cls(d.insts.get(id));
    let bound = null; const special = d.specials?.find((s) => { const b = new Map(); if (s.args.length !== args.length || !s.args.every((a, i) => unify(b, a, args[i]))) return false; bound = s.d.params.map((p) => b.get(p.name) || T.int); return true; }), from = special?.d || d, name = `${d.name}<${args.map(code).join(",")}>`, c = { d: "class", name, path: [...d.scope.path, name], bases: [], members: [], serial: serial++, tmpl: d, args, file: d.file, header: true }; d.insts.set(id, c); this.classes.push(c); if (!from.whole) return cls(c);
    this.within(from, from === d ? args : bound, from.from, () => { this.i++; while (this.t.k === "id" && !this.is("{")) { this.i++; if (this.is("<")) this.templateArgs(null); } this.classBody(c, from.toks[from.from].v, d.name); }); for (const m of d.members) this.memberFrom(c, m); return cls(c);
  }
  memberFrom(c, m) { if (!m.body && !m.isVar) return; const f = c.scope.own(m.name.startsWith("~") ? "~" : m.name === c.tmpl.name ? "()" : m.name)?.filter((x) => x.d === "fn" && !x.cut); if (f?.length) for (const x of f) x.from ||= { m, c }; }
  /** Runs something at another place of the words, with the names of a template said. */
  within(d, args, at, f) { const was = [this.toks, this.i, this.scope], s = new Scope("tmpl", null, d.scope); d.params.forEach((p, i) => { if (args[i]) s.add(p.name, p.type ? { d: "type", t: args[i] } : { d: "const", t: p.t || T.long, v: args[i].n }); }); this.toks = d.toks; this.i = at; this.scope = s; try { return f(s); } finally { [this.toks, this.i, this.scope] = was; } }
  maybe(f) { const at = this.i; try { const r = f(); if (r) return r; } catch (e) { if (!(e instanceof CxxError)) throw e; } this.i = at; return null; }

  // ---- Names
  lookup(n, s = this.scope) {
    const seen = new Set(), inside = (x) => { if (seen.has(x)) return null; seen.add(x); const l = x.k === "class" ? memberOf(x.d, n) : x.own(n); if (l?.length) return l; let all = null; for (const u of x.using) { const r = inside(u); if (r) all = all ? [...all, ...r] : r; } return all; };
    for (; s; s = s.up) { if (s.d && s.k === "class" && s.d.name.replace(/<.*/, "") === n) return [s.d]; const r = inside(s); if (r) return r; seen.clear(); } return null;
  }
  /** A name with all its "::" → { decls, last, targs, scope, of: the class or namespace it is said to be in } */
  name({ types = false } = {}) {
    let of = null, all = false; if (this.eat("::")) { of = { d: "ns", scope: this.root }; all = true; }
    for (;;) {
      const t = this.t; let n, decls, conv = null; if (this.eat("~")) { n = "~"; this.id(); if (this.is("<")) this.templateArgs(null); return { decls: of?.d === "class" ? memberOf(of, "~") : null, last: "~", of, at: t }; }
      if (t.v === "operator") { this.i++; n = this.operator(); if (typeof n !== "string") { conv = n; n = "operator conv"; } } else { this.eat("template"); n = this.id(); }
      if (of) { if (of.d === "ns") { const seen = new Set(), dig = (s) => { if (seen.has(s)) return null; seen.add(s); const l = s.own(n); if (l?.length) return l; for (const u of s.using) { const r = dig(u); if (r) return r; } return null; }; decls = dig(of.scope); } else if (of.d === "class") decls = of.name.replace(/<.*/, "") === n && !memberOf(of, n) ? (this.is("(") || this.is(")") ? memberOf(of, "()") || [of] : [of]) : memberOf(of, n); else decls = null; } else decls = this.lookup(n);
      let targs = null; const tm = decls?.find((d) => d.d === "tmpl" && d.kind === "class") || (this.is("<") && decls?.find((d) => d.d === "class" && d.tmpl)?.tmpl);
      if (tm && this.is("<")) { targs = this.templateArgs(tm.params); const c = this.classOf(tm, targs); decls = [c.k === "dep" ? { d: "type", t: c } : c.d]; targs = null; } else if (this.is("<") && decls?.some((d) => d.d === "tmpl" && d.kind === "fn")) targs = this.maybe(() => { const a = this.templateArgs(null); return this.t.k === "p" ? a : null; });
      if (this.is("::") && decls?.length && this.peek().v !== "*") { let d = decls.find((x) => x.d === "ns" || x.d === "class" || (x.d === "type" && ["cls", "dep"].includes(x.t.k)) || x.d === "enum"); if (d) { if (d.d === "type") d = d.t.k === "cls" ? d.t.d : { d: "dep", t: d.t }; this.i++; of = d; continue; } }
      else if (this.is("::") && !decls) this.fail(`"${n}" is not known`, t);
      return { decls, last: n, targs, of, at: t, conv, all };
    }
  }
  operator() { const t = this.t; if (t.v === "new" || t.v === "delete") { this.i++; if (this.is("[") && this.peek().v === "]") { this.i += 2; return `operator${t.v}[]`; } return `operator${t.v}`; } if (t.k === "p") { this.i++; if (t.v === "(") { this.want(")"); return "operator()"; } if (t.v === "[") { this.want("]"); return "operator[]"; } if (t.v === ">" && this.is(">") && !this.t.sp) { this.i++; return "operator>>"; } return `operator${t.v}`; } const s = this.specifiers(); let x = s.t; for (;;) { if (this.eat("*")) x = ptr(x); else if (this.eat("&")) x = ref(x); else if (this.eat("const")) x = konst(x); else break; } return { conv: x }; }

  // ---- Types
  typeStart() { const t = this.t; if (t.k !== "id") return t.v === "::" && this.t.k === "p"; if (SPEC.has(t.v)) return true; const d = this.lookup(t.v); return !!d && (d.some((x) => ["class", "type", "enum"].includes(x.d) || (x.d === "tmpl" && x.kind === "class")) || (d[0].d === "ns" && this.peek().v === "::")); }
  specifiers({ member = false } = {}) {
    const s = { t: null }, base = []; let c = false, v = false, sign = null, longs = 0, short = false;
    for (;;) {
      const t = this.t; if (t.k !== "id" && !(t.v === "::" && !s.t && !base.length)) break; const w = t.v;
      if (["static", "extern", "inline", "virtual", "explicit", "friend", "register", "typedef", "mutable", "asm", "constexpr"].includes(w)) { if (w === "asm" && this.peek().v === "(") break; s[w] = true; this.i++; if (w === "extern" && this.t.k === "str") { this.i++; s.c = true; } continue; } if (w === "const") { c = true; this.i++; continue; } if (w === "volatile") { v = true; this.i++; continue; } if (w === "__restrict" || w === "restrict" || w === "__inline" || w === "__inline__") { this.i++; continue; }
      if (w === "__attribute__" || w === "__declspec") { this.i++; const [a, b] = this.skip("(", ")"); if (this.toks.slice(a, b).some((x) => /weak/.test(x.v))) s.weak = true; continue; } if (w === "typename") { this.i++; continue; }
      if (w === "unsigned" || w === "signed") { sign = w; this.i++; continue; } if (w === "long") { longs++; this.i++; continue; } if (w === "short") { short = true; this.i++; continue; } if (["int", "char", "float", "double", "void", "bool", "_Bool", "wchar_t", "__wchar_t"].includes(w)) { if (base.length || s.t) break; base.push(w); this.i++; continue; }
      if (s.t || base.length || sign || longs || short) break; if (w === "class" || w === "struct" || w === "union") { s.t = this.classHead(w); s.defined = this.defined; continue; } if (w === "enum") { s.t = this.enumeration(); s.defined = true; continue; }
      const from = this.i; let n; n = this.name(); if (n.of && n.of.d === "class" && n.last === n.of.name.replace(/<.*/, "") && (this.is("(") || !n.decls)) { this.i = from; break; } if (n.of?.d === "dep") { s.t = { k: "tp", name: "?" }; continue; } // the constructor, outside its class
      const d = n.decls?.find((x) => ["class", "type", "enum"].includes(x.d)); if (!d) { this.i = from; if (!n.decls && !member && !s.friend) this.unknown = { name: n.last, at: n.at }; break; }
      if (d.d === "class" && this.scope.k === "class" && this.scope.d === d && this.is("(") && !n.of && !(this.peek().v === "*")) { this.i = from; break; } s.t = d.d === "class" ? cls(d) : d.d === "enum" ? { k: "enum", d } : d.t;
    }
    if (!s.t && (base.length || sign || longs || short)) { const b = base[0]; s.t = b === "char" ? (sign === "unsigned" ? T.uchar : sign ? T.schar : T.char) : b === "bool" || b === "_Bool" ? T.bool : b === "float" ? T.float : b === "double" ? (longs ? T.ldouble : T.double) : b === "void" ? T.void : b === "wchar_t" || b === "__wchar_t" ? T.wchar : short ? (sign === "unsigned" ? T.ushort : T.short) : longs > 1 ? (sign === "unsigned" ? T.ullong : T.llong) : longs ? (sign === "unsigned" ? T.ulong : T.long) : sign === "unsigned" ? T.uint : T.int; }
    if (s.t && c) s.t = konst(s.t); if (s.t && v) s.t = { ...s.t, v: true }; return s;
  }
  typeId() { this.unknown = null; const s = this.specifiers(); if (!s.t) this.fail(this.unknown ? `"${this.unknown.name}" is not known` : `A type is needed before "${this.t.v}"`, this.unknown?.at); return this.declarator(s.t, { abstract: true }).t; }
  /** → { name, t, of (the class before "::"), params, init }: what is around a name in a declaration */
  declarator(base, { abstract = false, member = false, block = false } = {}) {
    let t = base; for (;;) {
      if (this.eat("*")) { t = ptr(t); while (this.is("const") || this.is("volatile") || this.is("__restrict") || this.is("restrict")) { if (this.eat("const")) t = konst(t); else this.i++; } continue; } if (this.is("&") || this.is("&&")) { this.i++; t = ref(t); continue; } if (this.is("__attribute__")) { this.i++; this.skip("(", ")"); continue; }
      if ((this.t.k === "id" && !SPEC.has(this.t.v) && ["::", "<"].includes(this.peek().v)) || this.t.v === "::") { const m = this.maybe(() => { let n = this.i; while (this.toks[n].k === "id" || ["::", "<", ">", ","].includes(this.toks[n].v)) n++; if (this.toks[n].v !== "*" || this.toks[n - 1].v !== "::") return null; this.toks[n - 1] = { ...this.toks[n - 1], v: "::*" }; try { const l = this.name().decls, d = l?.find((x) => x.d === "class" || x.d === "type"); return this.is("::*") && d ? (d.d === "class" ? d : d.t.d?.path ? d.t.d : { d: "class", path: ["?"], name: "?", bases: [], members: [] }) : null; } finally { this.toks[n - 1] = { ...this.toks[n - 1], v: "::" }; } }); if (m) { this.i += 2; t = { k: "mptr", d: m, to: t }; if (this.eat("const")) t = konst(t); continue; } } break;
    }
    const out = { name: null, t, of: null, params: null }; let inner = null;
    if (this.is("(") && this.group(abstract)) { const from = this.i; this.skip("(", ")"); t = this.suffix(t, out, { member, block, group: true }); const after = this.i; this.i = from + 1; inner = this.declarator(t, { abstract, member }); this.want(")"); this.i = after; Object.assign(out, inner); if (inner.t.k === "ptr" || inner.t.k === "ref" || inner.t.k === "mptr" || inner.t.k === "arr") out.params = null; return out; }
    if (!abstract || this.t.k === "id" || this.is("::")) {
      if (this.t.k === "id" && !SPEC.has(this.t.v) || this.is("~") || this.is("::")) {
        const from = this.i; if (this.is("~")) { this.i++; this.id(); out.name = "~"; } else if (this.t.k === "id" && this.peek().v !== "::" && this.t.v !== "operator" && this.peek().v !== "<") { out.at = this.t; out.name = this.id(); }
        else { out.at = this.t; const n = this.name(); out.name = n.last; out.of = n.of; out.conv = n.conv; out.targs = n.targs; if (n.of?.d === "class" && n.last === n.of.name.replace(/<.*/, "") && n.last !== "~") out.name = "()"; if (n.conv) out.name = "operator conv"; }
      }
    }
    const was = this.scope; if (out.of?.scope) this.scope = out.of.scope; out.t = this.suffix(t, out, { member, block }); this.scope = was; while (this.is("__attribute__")) { const at = this.t; this.i++; const [a, b] = this.skip("(", ")"), k = this.toks.slice(a, b).findIndex((x) => /^_*aligned_*$/.test(x.v)), n = k < 0 ? 0 : Number(this.toks[a + k + 2]?.v) || 32; if (n > 32 || (n > 16 && !member && out.t.k !== "fn" && sizeOf(out.t) && sizeOf(out.t) < 32)) this.note(`${out.name} asks to begin at a multiple of ${n}: in a script everything from 32 bytes on begins at a multiple of 32, and the rest of 16`, at); } return out;
  }
  /** Whether "(" opens a group, as in (*name)(int), and not what a function takes. */
  group(abstract) { const a = this.peek(), b = this.peek(2); if (a.v === "*" || a.v === "&") return true; if (a.k !== "id") return false; if (!abstract && ((b.v === ")" && [";", "="].includes(this.peek(3).v)) || (b.v === "::" && this.peek(4).v === ")" && [";", "="].includes(this.peek(5).v)))) return true; const d = this.lookup(a.v); if (b.v === "::" && this.peek(3).v === "*") return true; if (b.v === "::" && this.peek(4)?.v === "::" && this.peek(5)?.v === "*") return true; return !abstract && !d && !SPEC.has(a.v) && b.v === ")" && ["(", "["].includes(this.peek(3).v); }
  suffix(t, out, { member, block, group }) {
    if (this.is("[")) { const dims = []; while (this.eat("[")) { if (this.is("]")) dims.push(0); else { const e = this.conditional(), n = this.constant(e); dims.push(n === null ? this.fail("The size of a list must be known") : n); } this.want("]"); } for (const n of dims.reverse()) t = arr(t, n); return t; }
    if (!this.is("(") || (!group && block && !this.takes()) || (!group && !member && !out.of && !block && !this.takes())) return t; const f = this.params(); out.params = f.params; let c = false; while (this.t.k === "id" && ["const", "volatile", "throw", "__attribute__"].includes(this.t.v)) { if (this.is("const")) c = true; if (this.is("throw") || this.is("__attribute__")) { this.i++; this.skip("(", ")"); } else this.i++; } return { k: "fn", ret: t, params: f.params.map((p) => p.t), va: f.va, c: c || undefined };
  }
  /** Whether what is between these brackets says what a function takes, and is not a value for a variable. */
  takes() { if (this.peek().v === ")" || this.peek().v === "...") return true; const was = this.i; this.i++; let r = this.typeStart(); if (r && !SPEC.has(this.t.v)) { r = !!this.maybe(() => { this.unknown = null; const s = this.specifiers(); if (!s.t) return null; const d = this.declarator(s.t, { abstract: false }); return this.is(",") || this.is(")") || this.is("=") ? { d } : null; }); } this.i = was; return r; }
  params() {
    this.want("("); const params = []; let va = false; if (this.is("void") && this.peek().v === ")") { this.i += 2; return { params, va }; }
    while (!this.is(")")) { if (this.eat("...")) { va = true; break; } this.unknown = null; const s = this.specifiers(); if (!s.t) this.fail(this.unknown ? `"${this.unknown.name}" is not known` : `A type is needed before "${this.t.v}"`, this.unknown?.at); const n = this.declarator(s.t), p = { d: "var", param: true, name: n.name, t: n.t.k === "arr" ? ptr(n.t.of) : n.t.k === "fn" ? ptr(n.t) : n.t, serial: serial++ }; if (this.eat("=")) { const from = this.i; p.def = { toks: this.toks, from, scope: this.scope }; let depth = 0; for (; ; this.i++) { const v = this.t.v; if (this.t.k !== "p") continue; if (v === "(" || v === "{") depth++; else if (v === ")" || v === "}") { if (!depth) break; depth--; } else if (v === "," && !depth) break; } } params.push(p); if (this.eat("...")) { va = true; break; } if (!this.eat(",")) break; } this.want(")"); return { params, va };
  }
  enumeration() {
    this.i++; let name = null; if (this.is("class") || this.is("struct")) this.i++; if (this.t.k === "id") { const n = this.name(); name = n.last; if (!this.is("{") && !this.is(":")) { const d = n.decls?.find((x) => x.d === "enum"); if (d) return { k: "enum", d }; } } if (this.eat(":")) this.specifiers();
    const d = { d: "enum", name: name || `@enum${serial}`, path: [...this.scope.path, name || `@enum${serial}`], serial: serial++ }; if (name) this.scope.add(name, d); const t = { k: "enum", d }; d.values = [];
    if (this.eat("{")) { let next = 0; while (!this.is("}")) { const n = this.id(); if (this.eat("=")) { const v = this.constant(this.conditional()); next = v ?? next; } const e = { d: "const", name: n, t, v: next++, owner: d }; d.values.push(e); this.scope.add(n, e); if (!this.eat(",")) break; } this.want("}"); } return t;
  }
  classHead(w) {
    this.i++; this.defined = false; while (this.is("__attribute__") || this.is("__declspec")) { this.i++; this.skip("(", ")"); } let d = null, name = null, s = this.scope; while (s.k === "tmpl" && false) s = s.up;
    if (this.t.k === "id") { const at = this.i; if (this.peek().v === "::" || this.peek().v === "<") { const n = this.name(); d = n.decls?.find((x) => x.d === "class"); name = n.last; if (!d) { const ty = n.decls?.find((x) => x.d === "type"); if (ty) return ty.t; } } else { name = this.id(); const here = this.is("{") || this.is(":") || this.is(";"), l = here ? s.own(name) : this.lookup(name); d = l?.find((x) => x.d === "class"); if (!d) { const ty = l?.find((x) => x.d === "type"); if (ty) return ty.t; const tm = l?.find((x) => x.d === "tmpl"); if (tm && !here) this.i = at; } } }
    if (!d) { d = { d: "class", name: name || `@class${serial}`, path: [...s.path, name || `@class${serial}`], bases: [], members: [], serial: serial++, file: this.t.file, unnamed: !name }; let to = s; if (name && !this.is("{") && !this.is(":") && !this.is(";")) while (to.up && to.k !== "ns") to = to.up; if (to !== s) d.path = [...to.path, name]; if (name) to.add(name, d); this.classes.push(d); }
    if (this.is("{") || (this.is(":") && !this.inBits)) { this.classBody(d, w); this.defined = true; } return cls(d);
  }
  classBody(d, w, short = d.name) {
    if (d.complete) { while (!this.is("{")) this.i++; this.skip("{", "}"); return; } d.union = w === "union"; d.line = this.t.line; d.file = this.t.file; d.scope = new Scope("class", d.name, this.scope, d); d.scope.path = d.path; d.at = this.t; d.complete = false;
    if (this.eat(":")) do { while (["public", "private", "protected", "virtual"].includes(this.t.v)) { if (this.is("virtual")) this.note("Virtual bases are not supported", this.t); this.i++; } const s = this.specifiers(); if (s.t?.k !== "cls") this.fail(`"${this.t.v}" is not a class`); if (!s.t.d.complete) this.note(`${s.t.d.name} is not complete here`, this.t); d.bases.push({ d: s.t.d }); } while (this.eat(","));
    this.want("{"); const was = this.scope; this.scope = d.scope; const late = this.late; this.late = [];
    while (!this.is("}")) {
      if (this.i >= this.toks.length) this.fail('"}" is missing'); if (this.eat(";")) continue; if (["public", "private", "protected"].includes(this.t.v)) { this.i++; this.want(":"); continue; }
      const at = this.i; try { if (this.is("friend")) { this.recover(this.i); continue; } if (this.is("using")) { this.using(); continue; } if (this.is("template")) { this.template(); continue; } if (this.is("static_assert")) { this.external(); continue; } this.member(d, short); } catch (e) { if (!(e instanceof CxxError)) throw e; this.note(e.message, e.at); this.recover(at); }
    }
    this.i++; this.scope = was; d.complete = true; d.layout = null; for (const f of this.late) this.finish(f); this.late = late; if (!this.late) this.late = null;
  }
  finish(f) { if (this.mine(f.file)) this.waiting.push(f); }
  /** A header that points to a class it forgets to name: it works only after another header. Without this member all those behind it would be in the wrong place. */
  leans() { const n = this.t.v; if (this.t.k !== "id" || this.mine(this.t.file) || !["*", "&"].includes(this.peek().v) || this.lookup(n)) return false; const d = { d: "class", name: n, path: [n], bases: [], members: [], serial: serial++, file: this.t.file }; this.root.add(n, d); this.classes.push(d); return true; }
  member(d, short) {
    this.unknown = null; const at = this.t, from = this.i; let s = this.specifiers({ member: true }); if (!s.t && this.leans()) { this.i = from; s = this.specifiers({ member: true }); } const ctor = !s.t && this.t.k === "id" && this.t.v === short && this.peek().v === "(", dtor = this.is("~"); if (!s.t && !ctor && !dtor && !this.is("operator")) this.fail(this.unknown || this.t.k === "id" ? `"${this.unknown?.name || this.t.v}" is not known` : `"${this.t.v}" is not expected here`, this.unknown?.at);
    if (this.eat(";")) { if (s.t.k === "cls" && s.t.d.unnamed && s.defined) { const v = { d: "var", name: "", t: s.t, field: true, cls: d }; d.members.push({ k: "var", v }); for (const [n, l] of s.t.d.scope.names) for (const x of l) if (x.field) d.scope.add(n, { ...x, within: [v, ...(x.within || [])], real: x }); } return; }
    for (;;) {
      let n; if (ctor) { this.i++; n = { name: "()", at, of: null }; n.t = this.suffix(T.void, n, { member: true }); } else if (dtor) { this.i++; this.id(); n = { name: "~", at, of: null }; n.t = this.suffix(T.void, n, { member: true }); }
      else if (this.is(":")) n = { name: "", t: s.t, at: this.t }; else n = this.declarator(s.t || T.void, { member: true }); if (n.conv) { n.t = { ...n.t, ret: n.conv.conv }; }
      if (s.typedef) d.scope.add(n.name, { d: "type", t: n.t, name: n.name }); else if (n.t.k === "fn" && n.params) { const f = this.func(n, s, d.scope, at); f.cls = d; f.ctor = ctor; f.dtor = dtor; f.owner = d; if (s.virtual) f.virtual = true; if (!f.dup) { d.members.push({ k: "fn", f }); d.scope.add(n.name, f); } if (this.is("=") && this.peek().v === "0") { this.i += 2; f.pure = true; } if (this.is("{") || (this.is(":") && ctor)) { this.cut(f); this.late.push(f); return; } if (this.is("asm") || s.asm) f.asm = true; }
      else { const v = { d: "var", name: n.name, t: n.t, field: !s.static, static: s.static, cls: d, owner: d, where: n.at || at, file: at.file, serial: serial++ }; if (this.eat(":")) { this.inBits = true; v.bits = this.constant(this.conditional()); this.inBits = false; } if (s.static && this.eat("=")) { v.init = this.initializer(); if (v.t.c) v.v = this.constant(v.init); } d.members.push({ k: "var", v }); if (n.name) d.scope.add(n.name, v); }
      if (this.eat(",")) continue; this.want(";"); return;
    }
  }
  /** What is known of a function, before its body. */
  func(n, s, scope, at) { const op = /^operator(.+)$/.exec(n.name || ""); return { d: "fn", name: n.name, t: n.t, params: n.params, owner: scope.path.length ? { path: scope.path, d: scope.d } : null, static: s.static, inline: s.inline, scope, at, file: at.file, line: at.line, op: op ? (n.conv ? "conv" : op[1].trim()) : null, serial: serial++, c: !!(s.c || (this.linkC && scope.k === "ns")) && !op, asm: s.asm, weak: s.weak }; }
  cut(f) { f.toks = this.toks; f.file = this.t.file; f.header = !this.mine(this.t.file); f.from = null; const from = this.i; if (this.is(":")) { let depth = 0; while (!(this.is("{") && !depth)) { if (this.is("(")) depth++; if (this.is(")")) depth--; this.i++; } } this.skip("{", "}"); f.cut = [from, this.i]; }

  // ---- Declarations
  declaration({ block = false, special = false, of = null } = {}) {
    this.unknown = null; const at = this.t, from = this.i, s = this.specifiers(), vars = []; if (s.t && this.eat(";")) { if (s.t.k === "cls" && s.t.d.unnamed && s.defined && !s.typedef && s.t.d.union) this.note("A union without a name out of a class is not supported", at); return vars; }
    const outside = !s.t; if (outside) { // a constructor, a destructor or a conversion, out of its class
      const n = this.maybe(() => { const d = this.declarator(T.void); return d.of && d.params ? d : null; }); if (!n) this.fail(this.unknown ? `"${this.unknown.name}" is not known` : `"${at.v}" is not known`, this.unknown?.at || at); if (n.conv) n.t = { ...n.t, ret: n.conv.conv }; this.define(n, s, at); return vars;
    }
    for (;;) {
      const n = this.declarator(s.t, { block }); if (!n.name) this.fail(this.unknown ? `"${this.unknown.name}" is not known` : `A name is needed before "${this.t.v}"`); if (n.conv) n.t = { ...n.t, ret: n.conv.conv }; n.at ||= at;
      if (s.typedef) { const old = this.scope.own(n.name)?.find((x) => x.d === "type"); if (!old) this.scope.add(n.name, { d: "type", t: n.t, name: n.name }); if (s.t.k === "cls" && s.t.d.unnamed && n.t === s.t) { s.t.d.name = n.name; s.t.d.path = [...s.t.d.path.slice(0, -1), n.name]; s.t.d.unnamed = false; if (s.t.d.scope) s.t.d.scope.path = s.t.d.path; } if (s.t.k === "enum" && s.t.d.name[0] === "@") { s.t.d.name = n.name; s.t.d.path = [...s.t.d.path.slice(0, -1), n.name]; } }
      else if (n.t.k === "fn" && (n.params || n.t.params)) { if (this.define(n, s, at, special, of)) return vars; }
      else {
        const owner = n.of ? n.of.scope : this.scope; let v = !block ? owner.own(n.name)?.find((x) => x.d === "var") : null; const isExtern = s.extern && !this.is("=") && !this.is("(") && !this.is("{"); if (!v) { v = { d: "var", name: n.name, t: n.t, owner: owner.path.length && !block ? { path: owner.path } : null, at: n.at, file: at.file, line: at.line, serial: serial++, static: s.static, block, scope: owner }; if (isExtern) v.extern = true; if (!n.of || !owner.own(n.name)) owner.add(n.name, v); if (!block) { this.vars.push(v); if (this.mine(at.file) && (s.static || (n.t.c && !s.extern)) && owner.k === "ns") this.local.push([owner, n.name, v]); } } else if (n.t.k === "arr" && !v.t.n) v.t = n.t;
        if (!isExtern) { v.defined = true; v.extern = false; v.from = at.file; v.unit = this.file; v.definedAt = n.at; if (!this.vars.includes(v) && !block) this.vars.push(v); }
        if (!block && this.eat(":")) { v.address = this.constant(this.conditional()); v.extern = true; v.defined = false; }
        const was = this.scope; if (n.of) this.scope = n.of.scope; if (this.eat("=")) { v.init = this.initializer(); } else if (this.is("(")) { const [a, b] = [this.i, 0]; this.i++; v.args = this.list(")"); this.want(")"); } this.scope = was; if (v.t.k === "arr" && !v.t.n && v.init) v.t = arr(v.t.of, v.init.k === "list" ? v.init.items.length : v.init.k === "str" ? v.init.v.length + 1 : 0); if (v.init && v.t.c && v.t.k !== "arr") v.v = this.constant(v.init); vars.push(v);
      }
      if (this.eat(",")) continue; if (!this.eat(";")) this.fail(`";" is needed before "${this.t.v}"`); return vars;
    }
  }
  /** A function out of a class. true when it had a body. */
  define(n, s, at, special = false, of = null) {
    if (!n.params) n.params = n.t.params.map((t) => ({ d: "var", param: true, name: null, t, serial: serial++ })); let owner = n.of ? n.of.scope : this.scope; while (!n.of && owner.k === "block") owner = owner.up; if (!owner) this.fail("This class is not known"); const f = this.func(n, s, owner, at), old = owner.own(n.name)?.find((x) => x.d === "fn" && same(x, f) && !!x.targs === !!special), had = old || f;
    if (n.of?.d === "class") { f.cls = n.of; f.ctor = n.name === "()"; f.dtor = n.name === "~"; } if (special) { f.targs = n.targs || (of ? this.deduce(of, f.params.map((p) => p.t)) : null); }
    if (old) { old.params.forEach((p, i) => { n.params[i].def ??= p.def; }); if (s.static && !n.of) old.static = true; } else { owner.add(n.name, f); if (this.mine(at.file) && s.static && owner.k === "ns") this.local.push([owner, n.name, f]); }
    if (!old) this.fns.push(f); if (this.is("{") || (this.is(":") && f.ctor)) { if (had.cut && !had.weak && !had.header) this.note(`${n.name} is written twice`, at); had.params = n.params; had.asm ||= s.asm; had.at = at; had.line = at.line; had.unit = this.file; this.cut(had); had.symbol = undefined; if (!had.header) this.waiting.push(had); return true; } return false;
  }
  initializer() { if (!this.is("{")) return this.assignment(); const at = this.t; this.i++; const items = []; while (!this.is("}")) { items.push(this.initializer()); if (!this.eat(",")) break; } this.want("}"); return { k: "list", items, at }; }
  list(end) { const out = []; while (!this.is(end)) { out.push(this.assignment()); if (!this.eat(",")) break; } return out; }

  /** What the names in assembly are: those of this file alone are not known later. */
  namesIn(toks) { const out = new Map(); for (const t of toks) if (t.k === "id" && !out.has(t.v)) { const l = this.lookup(t.v); if (l) out.set(t.v, [...l]); } return out; }

  // ---- The body of a function
  body(f) {
    if (f.how) return this.hooked(f); if (f.tree) return f.tree; if (f.from?.m) { const { m, c } = f.from; this.within(m, c.args, m.from, () => { const s = this.specifiers({ member: true }); let n = this.declarator(s.t || T.void); f.params = n.params || f.params; f.asm = s.asm; this.cut(f); f.home = this.scope; }); }
    if (!f.cut) return null; const was = [this.toks, this.i, this.scope]; this.toks = f.toks; this.i = f.cut[0]; const s = new Scope("block", null, f.home ? Object.assign(new Scope("class", f.cls.name, f.home, f.cls), { path: f.cls.path }) : f.scope); s.fn = f; this.scope = s; for (const p of f.params) if (p.name) s.add(p.name, p);
    try {
      if (f.asm) { this.i = f.cut[0]; const [a, b] = this.skip("{", "}"); f.tree = { k: "asm", toks: this.toks.slice(a, b), at: f.at, whole: true, scope: this.scope, names: this.namesIn(this.toks.slice(a, b)) }; return f.tree; }
      f.inits = []; if (this.eat(":")) do { const at = this.t, n = this.name(), init = { at, name: n.last, base: n.decls?.find((d) => d.d === "class") || (n.decls?.find((d) => d.d === "type")?.t.d) || (n.last === "()" ? n.of : null), field: n.decls?.find((d) => d.field) }; this.want("("); init.args = this.list(")"); this.want(")"); f.inits.push(init); } while (this.eat(",")); f.tree = this.block(); return f.tree;
    } catch (e) { if (!(e instanceof CxxError)) throw e; f.error = e; this.note(e.message, e.at); return null; } finally { [this.toks, this.i, this.scope] = was; }
  }
  hooked(h) { const was = [this.toks, this.i, this.scope]; this.toks = h.toks; this.scope = h.scope; try { h.trees = h.args.map(([a, b], i) => { this.i = a; return a === b ? null : this.assignment(); }); } catch (e) { if (!(e instanceof CxxError)) throw e; h.error = e; this.note(e.message, e.at); } finally { [this.toks, this.i, this.scope] = was; } }
  block() { const at = this.t; this.want("{"); const was = this.scope; this.scope = new Scope("block", null, was); const list = []; while (!this.is("}")) { if (this.i >= this.toks.length) this.fail('"}" is missing'); list.push(...[this.statement()].flat()); } const end = this.t; this.i++; this.scope = was; return { k: "block", list, at, end }; }
  inner() { const was = this.scope; this.scope = new Scope("block", null, was); const s = [this.statement()].flat(); this.scope = was; return s.length === 1 && s[0].k === "block" ? s[0] : { k: "block", list: s, at: s[0]?.at || this.t }; }
  statement() {
    const at = this.t, v = at.v; if (at.k === "p") { if (v === "{") return this.block(); if (v === ";") { this.i++; return { k: "empty", at }; } }
    if (at.k === "id") {
      if (this.peek().v === ":" && this.peek(2).v !== ":" && !["default", "case"].includes(v)) { this.i += 2; return [{ k: "label", name: v, at }, ...(this.is("}") ? [] : [this.statement()].flat())]; }
      switch (v) {
        case "if": { this.i++; this.want("("); const was = this.scope; this.scope = new Scope("block", null, was); const c = this.condition(); this.want(")"); const yes = this.inner(), no = this.eat("else") ? this.inner() : null; this.scope = was; return { k: "if", c, yes, no, at }; }
        case "while": { this.i++; this.want("("); const was = this.scope; this.scope = new Scope("block", null, was); const c = this.condition(); this.want(")"); const body = this.inner(); this.scope = was; return { k: "while", c, body, at }; }
        case "do": { this.i++; const body = this.inner(); if (!this.eat("while")) this.fail('"while" is missing'); this.want("("); const c = this.expr(); this.want(")"); this.want(";"); return { k: "do", c, body, at }; }
        case "for": { this.i++; this.want("("); const was = this.scope; this.scope = new Scope("block", null, was); let init = null; if (!this.eat(";")) { init = this.isDeclaration() ? { k: "decl", vars: this.declaration({ block: true }), at } : { k: "expr", e: this.expr(), at }; if (init.k === "expr") this.want(";"); } const c = this.is(";") ? null : this.condition(); this.want(";"); const step = this.is(")") ? null : this.expr(); this.want(")"); const body = this.inner(); this.scope = was; return { k: "for", init, c, step, body, at }; }
        case "switch": { this.i++; this.want("("); const c = this.expr(); this.want(")"); const body = this.inner(); return { k: "switch", c, body, at }; }
        case "case": { this.i++; const e = this.conditional(); this.want(":"); return [{ k: "case", e, at }, ...(this.is("}") ? [] : [this.statement()].flat())]; } case "default": this.i++; this.want(":"); return [{ k: "default", at }, ...(this.is("}") ? [] : [this.statement()].flat())];
        case "break": case "continue": this.i++; this.want(";"); return { k: v, at }; case "return": { this.i++; const e = this.is(";") ? null : this.is("{") ? this.initializer() : this.expr(); this.want(";"); return { k: "return", e, at }; } case "goto": { this.i++; const name = this.id(); this.want(";"); return { k: "goto", name, at }; }
        case "asm": case "__asm": case "__asm__": { this.i++; while (this.is("volatile") || this.is("__volatile__")) this.i++; if (this.is("{")) { const [a, b] = this.skip("{", "}"); this.eat(";"); return { k: "asm", toks: this.toks.slice(a, b), at, scope: this.scope, names: this.namesIn(this.toks.slice(a, b)) }; } if (this.is("(")) { this.i++; let text = ""; while (this.t.k === "str") text += unquote(this.toks[this.i++].v); const ops = []; while (this.eat(":")) { const l = []; while (this.t.k === "str") { const how = unquote(this.toks[this.i++].v); if (this.eat("(")) { l.push({ how, e: this.expr() }); this.want(")"); } if (!this.eat(",")) break; } ops.push(l); } this.want(")"); this.eat(";"); return { k: "asm", text, ops, at }; } const line = this.t.line, from = this.i; while (this.t.line === line && !this.is("}") && !this.is(";")) this.i++; this.eat(";"); return { k: "asm", toks: this.toks.slice(from, this.i), at, scope: this.scope, names: this.namesIn(this.toks.slice(from, this.i)) }; }
        case "using": this.using(); return []; case "namespace": this.namespace(); return []; case "try": { this.i++; const b = this.block(); while (this.eat("catch")) { this.skip("(", ")"); this.skip("{", "}"); } return b; }
      }
    }
    if (this.isDeclaration()) return { k: "decl", vars: this.declaration({ block: true }), at }; const e = this.expr(); this.want(";"); return { k: "expr", e, at };
  }
  condition() { if (this.isDeclaration()) { const at = this.t, s = this.specifiers(), n = this.declarator(s.t, { block: true }), v = { d: "var", name: n.name, t: n.t, at: n.at, serial: serial++, block: true }; this.scope.add(n.name, v); this.want("="); v.init = this.assignment(); return { k: "declared", v, at }; } return this.expr(); }
  isDeclaration() {
    const t = this.t; if (t.k !== "id" && t.v !== "::") return false; if (SPEC.has(t.v) && !["char", "short", "int", "long", "float", "double", "bool", "unsigned", "signed", "wchar_t"].includes(t.v)) return true; if (!this.typeStart()) return false;
    const at = this.i; let r = false; try { const n = this.classes.length; this.unknown = null; const s = this.specifiers(); if (s.t) r = s.defined || (this.t.k === "id" && !["operator"].includes(this.t.v)) || (this.is("*") || this.is("&")) && (() => { let j = this.i; while (["*", "&", "const", "volatile"].includes(this.toks[j].v)) j++; return this.toks[j].k === "id" || (this.toks[j].v === "(" && this.toks[j + 1].v === "*"); })() || (this.is("(") && this.peek().v === "*" && this.peek(2).k === "id" && this.peek(3).v === ")" && this.peek(4).v === "(") || (this.is("(") && this.peek(2).v === "::" && this.peek(3).v === "*") || (this.is("(") && this.peek().k === "id" && this.peek(2).v === ")" && [";", "="].includes(this.peek(3).v)); } catch (e) { if (!(e instanceof CxxError)) throw e; } this.i = at; return r;
  }

  // ---- Values
  expr() { let e = this.assignment(); while (this.is(",")) { const at = this.t; this.i++; e = { k: "comma", a: e, b: this.assignment(), at }; } return e; }
  assignment() { const a = this.conditional(); if (this.t.k === "p" && ASSIGN.has(this.t.v)) { const at = this.t; this.i++; return { k: "asg", op: at.v, a, b: this.is("{") ? this.initializer() : this.assignment(), at }; } return a; }
  conditional(low = 0) { const c = this.binary(low); if (!this.is("?") || low) return c; const at = this.t; this.i++; const a = this.expr(); this.want(":"); return { k: "cond", c, a, b: this.assignment(), at }; }
  additive(inTemplate = false) { return this.binary(inTemplate ? 7 : 0, inTemplate); }
  binary(low, noMore = false) { let a = this.unary(); for (;;) { const t = this.t, r = t.k === "p" ? RANK[t.v] : 0; if (!(r > low) || (noMore && (t.v === ">" || t.v === ">>"))) return a; this.i++; a = { k: "bin", op: t.v, a, b: this.binary(r, noMore), at: t }; } }
  unary() {
    const t = this.t; if (t.k === "p") {
      if (["!", "~", "-", "+", "*", "&"].includes(t.v)) { this.i++; const a = this.unary(); return { k: "un", op: t.v, a, at: t }; } if (t.v === "++" || t.v === "--") { this.i++; return { k: "un", op: t.v, a: this.unary(), at: t }; }
      if (t.v === "(") { const c = this.cast(); if (c) return c; }
    } else if (t.k === "id") {
      if (t.v === "sizeof") { this.i++; if (this.is("(")) { const r = this.maybe(() => { this.i++; if (!this.typeStart()) return null; const x = this.typeId(); return this.eat(")") ? { k: "sizeof", t: x, at: t } : null; }); if (r) return r; } return { k: "sizeof", e: this.unary(), at: t }; }
      if (t.v === "new") return this.fresh(); if (t.v === "delete") { this.i++; let many = false; if (this.is("[")) { this.i++; this.want("]"); many = true; } return { k: "delete", e: this.unary(), many, at: t }; }
    }
    return this.postfix(this.primary());
  }
  cast() { const t = this.t; return this.maybe(() => { this.i++; if (!this.typeStart()) return null; const x = this.typeId(); if (!this.eat(")")) return null; const n = this.t; if (this.is("{") && ["cls", "arr"].includes(x.k)) return this.postfix({ k: "make", t: x, args: [this.initializer()], at: t }); if (n.k === "p" && !["(", "!", "~", "-", "+", "*", "&", "::", "++", "--"].includes(n.v)) return null; if (n === END) return null; if (n.k === "p" && ["-", "+", "*", "&"].includes(n.v) && x.k !== "ptr" && x.k !== "b" && x.k !== "enum" && x.k !== "cls" && x.k !== "ref" && x.k !== "fn") return null; return { k: "cast", how: "c", t: x, e: this.unary(), at: t }; }); }
  fresh() {
    const at = this.t; this.i++; let place = null; if (this.is("(")) { const r = this.maybe(() => { this.i++; const l = this.list(")"); return this.eat(")") && (this.typeStart() || this.is("(")) ? { l } : null; }); if (r) place = r.l; } let group = false; if (this.is("(")) { this.i++; group = true; }
    this.unknown = null; const s = this.specifiers(); if (!s.t) this.fail(`"${this.unknown?.name || this.t.v}" is not a type`); let t = s.t, count = null; while (this.is("*") || this.is("const")) { if (this.eat("*")) t = ptr(t); else { this.i++; t = konst(t); } } if (this.is("(") && this.peek().v === "*") { this.i++; this.eat("*"); this.want(")"); const f = this.params(); t = ptr({ k: "fn", ret: t, params: f.params.map((p) => p.t) }); } if (this.eat("[")) { count = this.expr(); this.want("]"); const more = []; while (this.eat("[")) { more.push(this.constant(this.conditional())); this.want("]"); } for (const n of more.reverse()) t = arr(t, n); } if (group) this.want(")"); let args = null; if (this.eat("(")) { args = this.list(")"); this.want(")"); } return { k: "new", t, args, count, place, at };
  }
  primary() {
    const t = this.t; if (t.k === "num") { this.i++; const n = number(t.v); return { k: "num", v: n.v, t: T[n.t], hex: /^0x/i.test(t.v), at: t }; } if (t.k === "chr") { this.i++; const v = unquote(t.v), wide = t.v[0] === "L"; let n = 0; for (const c of v) n = n * 256 + c.charCodeAt(0); return { k: "num", v: v.length === 1 ? (n > 127 && !wide ? n - 256 : n) : n, t: v.length > 1 ? T.int : wide ? T.wchar : T.char, chr: v.length === 1 ? v : null, at: t }; }
    if (t.k === "str") { let v = "", wide = false; while (this.t.k === "str") { wide ||= this.t.v[0] === "L"; v += unquote(this.t.v); this.i++; } return { k: "str", v, wide, at: t }; }
    if (t.v === "(") { this.i++; const e = this.expr(); this.want(")"); return { k: "paren", e, at: t }; } if (t.v === "[" && t.k === "p") this.fail("A function without a name cannot be read: C++03 has none");
    if (t.k === "id") {
      if (t.v === "this") { this.i++; return { k: "this", at: t }; } if (t.v === "true" || t.v === "false") { this.i++; return { k: "bool", v: t.v === "true", at: t }; } if (/^(static|reinterpret|const|dynamic)_cast$/.test(t.v)) { this.i++; this.want("<"); const x = this.typeId(); if (this.is(">>")) this.toks[this.i] = { ...this.t, v: ">" }; else this.want(">"); this.want("("); const e = this.expr(); this.want(")"); return { k: "cast", how: t.v, t: x, e, at: t }; }
      if (SPEC.has(t.v)) { const s = this.specifiers(); if (!s.t || !this.is("(")) this.fail(`"${t.v}" is not expected here`); this.i++; const args = this.list(")"); this.want(")"); return { k: "make", t: s.t, args, at: t }; } if (t.v === "va_arg" || t.v === "_var_arg_typeof") { this.i++; this.want("("); if (this.typeStart()) { const x = this.typeId(); this.want(")"); return { k: "typeof", t: x, at: t }; } }
    }
    if (t.k !== "id" && t.v !== "::") this.fail(`"${t.v}" is not expected here`); const n = this.name(); if (!n.decls) this.fail(`"${n.last}" is not known`, t); const ty = n.decls.find((d) => ["class", "type", "enum"].includes(d.d));
    if (ty && !n.decls.some((d) => ["fn", "var", "const"].includes(d.d))) { const x = ty.d === "class" ? cls(ty) : ty.d === "enum" ? { k: "enum", d: ty } : ty.t; if (this.is("(")) { this.i++; const args = this.list(")"); this.want(")"); return { k: "make", t: x, args, at: t }; } if (this.is("{")) return { k: "make", t: x, args: [this.initializer()], at: t }; this.fail(`"${n.last}" is a type`, t); }
    if (n.decls[0].d === "ns") this.fail(`"${n.last}" is a namespace`, t); const inside = n.decls.filter((d) => !["ns", "class", "type"].includes(d.d)); return { k: "name", decls: inside, name: n.last, targs: n.targs, qual: n.of && (n.of.d !== "ns" || n.of.scope !== this.root) ? n.of : null, at: t, within: this.scope };
  }
  postfix(e) {
    for (;;) {
      const t = this.t; if (t.k !== "p") return e; if (t.v === "(") { this.i++; const args = this.list(")"); this.want(")"); e = { k: "call", f: e, args, at: e.at || t }; }
      else if (t.v === "[") { this.i++; const i = this.expr(); this.want("]"); e = { k: "index", a: e, i, at: t }; } else if (t.v === "++" || t.v === "--") { this.i++; e = { k: "post", op: t.v, a: e, at: t }; }
      else if (t.v === "." || t.v === "->") { this.i++; const m = { k: "member", a: e, arrow: t.v === "->", at: this.t }; this.eat("template"); if (this.is("~")) { this.i++; this.id(); m.name = "~"; } else if (this.t.v === "operator") { this.i++; const o = this.operator(); m.name = typeof o === "string" ? o : "operator conv"; } else if (this.peek().v === "::") { const n = this.name(); m.name = n.last; m.qual = n.of; m.targs = n.targs; } else { m.name = this.id(); if (this.is("<")) m.targs = this.maybe(() => { const a = this.templateArgs(null); return this.is("(") ? a : null; }); } e = m; } else return e;
    }
  }

  // ---- Values that are known while reading. null: it is not one
  constant(e) {
    if (!e) return null; const c = (x) => this.constant(x), whole = (v) => (v === null ? null : v);
    switch (e.k) {
      case "num": return e.v; case "bool": return e.v ? 1 : 0; case "paren": return c(e.e); case "name": { const d = e.decls[0]; if (d.d === "const") return d.v; if (d.d === "var" && d.t.c) return d.v ?? (d.init ? c(d.init) : null); return null; } case "sizeof": { const t = e.t || (e.e.k === "paren" ? e.e.e : e.e).decls?.[0]?.t || this.typeOf?.(e.e); return t ? sizeOf(t.k === "ref" ? t.to : t) : null; }
      case "cast": case "make": { const v = c(e.k === "cast" ? e.e : e.args[0]); if (v === null || !e.t) return null; if (isInt(e.t)) { const n = Math.trunc(v), s = sizeOf(e.t); if (e.t.k === "b" && e.t.n === "bool") return n ? 1 : 0; if (s === 8) return n; const m = 2 ** (s * 8), u = ((n % m) + m) % m; return (e.t.k === "b" && /^u|wchar/.test(e.t.n)) || u < m / 2 ? u : u - m; } return isReal(e.t) ? (e.t.n === "float" ? Math.fround(v) : v) : e.t.k === "ptr" ? v : null; }
      case "member": case "index": { const w = this.where(e); return w?.t.k === "arr" ? w.v : null; } case "un": { if (e.op === "&") return this.where(e.a)?.v ?? null; const a = c(e.a); if (a === null) return null; return e.op === "-" ? -a : e.op === "+" ? a : e.op === "!" ? +!a : e.op === "~" ? (a > 0x7fffffff ? ~a >>> 0 : ~a) : null; } case "cond": { const x = c(e.c); return x === null ? null : c(x ? e.a : e.b); }
      case "bin": { const a = c(e.a), b = c(e.b); if (a === null || b === null) return null; const big = a > 0x7fffffff || b > 0x7fffffff, w = (n) => (big ? n >>> 0 : n | 0), real = !Number.isInteger(a) || !Number.isInteger(b) || this.real(e.a) || this.real(e.b); switch (e.op) { case "+": return a + b; case "-": return a - b; case "*": return a * b; case "/": return b ? (real ? a / b : Math.trunc(a / b)) : null; case "%": return b ? a % b : null; case "<<": return w(a << b); case ">>": return big ? a >>> b : a >> b; case "&": return w(a & b); case "|": return w(a | b); case "^": return w(a ^ b); case "==": return +(a === b); case "!=": return +(a !== b); case "<": return +(a < b); case ">": return +(a > b); case "<=": return +(a <= b); case ">=": return +(a >= b); case "&&": return +(!!a && !!b); case "||": return +(!!a || !!b); } return null; }
    } return null;
  }
  /** The place of something reached from a number, as in &((T*)0)->mField. → { v, t } or null */
  where(e) {
    while (e.k === "paren") e = e.e; const to = (x) => { while (x.k === "paren") x = x.e; if (x.k !== "cast" || x.t?.k !== "ptr") return null; const v = this.constant(x); return v === null ? null : { v, t: x.t.to }; }; if (e.k === "un" && e.op === "*") return to(e.a); if (e.k === "index") { const a = this.where(e.a), i = a?.t.k === "arr" ? this.constant(e.i) : null; return i === null ? null : { v: a.v + i * sizeOf(a.t.of), t: a.t.of }; }
    if (e.k !== "member") return null; const o = e.arrow ? to(e.a) : this.where(e.a); if (o?.t.k !== "cls" || !o.t.d.complete) return null; const x = memberOf(o.t.d, e.name)?.[0]; if (x?.d !== "var" || x.static) return null; const real = x.real || x, home = x.within ? x.within[0].cls : x.cls, inside = (d) => { if (d === home) return 0; const l = layout(d); for (const [i, b] of d.bases.entries()) { const r = inside(b.d); if (r !== null) return (l.bases?.[i]?.at || 0) + r; } return null; }; let v = inside(o.t.d); if (v === null) return null; layout(home); for (const w of x.within || []) { if (w.t.k === "cls") layout(w.t.d); v += w.at || 0; } layout(real.cls); return { v: o.v + v + (real.at || 0), t: real.t };
  }
  real(e) { return e.k === "num" ? isReal(e.t) : e.k === "paren" ? this.real(e.e) : e.k === "un" ? this.real(e.a) : e.k === "bin" ? this.real(e.a) || this.real(e.b) : e.k === "cast" ? isReal(e.t) : e.k === "name" ? !!e.decls[0].t && isReal(e.decls[0].t) : false; }

  // ---- Functions that are templates: which types these values ask for
  deduce(d, types, given = null) {
    if (given && given.length >= d.params.length) return given; const bound = new Map(); given?.forEach((g, i) => bound.set(d.params[i].name, g)); let params;
    try { params = d.shape ||= this.within(d, d.params.map((p) => ({ k: "tp", name: p.name })), d.from, () => { this.unknown = null; return this.head(d)[1].params.map((p) => p.t); }); } catch (e) { if (!(e instanceof CxxError)) throw e; return null; }
    if (types.length > params.length) return null; for (let i = 0; i < types.length; i++) if (types[i] && !unify(bound, params[i], types[i])) return null; const out = []; for (const [i, p] of d.params.entries()) { const b = bound.get(p.name) || (p.def ? this.within(d, out, p.def[0], () => (p.type ? this.typeId() : { k: "val", n: this.constant(this.additive(true)) })) : null); if (!b) return null; out.push(b); } return out;
  }
  /** What stands before the body of a function that is a template. */
  head(d) { const member = d.scope.k === "class"; if (d.name !== "()") { const s = this.specifiers({ member }); return [s, this.declarator(s.t || T.void, { member })]; } while (this.peek().v !== "(") this.i++; const s = {}, n = { name: "()", at: this.t, of: null }; this.i++; n.t = this.suffix(T.void, n, { member: true }); return [s, n]; }
  /** A function made from a template. */
  fnOf(d, args) {
    const id = args.map(key).join(","); if (d.insts.has(id)) return d.insts.get(id);
    return this.within(d, args, d.from, (s) => { this.unknown = null; const at = this.t, [spec, n] = this.head(d), f = this.func({ ...n, name: d.name }, spec, d.scope, at); f.targs = args; f.tmpl = d; f.header = !this.mine(d.file); if (d.scope.k === "class") { f.cls = d.scope.d; f.owner = d.scope.d; f.ctor = d.name === "()"; } d.insts.set(id, f); if (this.is("{") || (this.is(":") && f.ctor)) { this.cut(f); f.scope = s; } return f; });
  }
}
/** Which types stand for the names of a template when p is to be a. */
function unify(bound, p, a) {
  if (!a) return true; if (p.k === "tp") { a = a.k === "arr" ? ptr(a.of) : a.k === "fn" ? ptr(a) : p.c ? plain(a) : a; const was = bound.get(p.name); if (was) return key(plain(was)) === key(plain(a)); bound.set(p.name, a); return true; } if (p.k === "ref") return unify(bound, p.to, a.k === "ref" ? a.to : p.to.c ? plain(a) : a); if (a.k === "ref") a = a.to; if (p.k === "ptr") { if (a.k === "arr") a = ptr(a.of); return a.k === "ptr" && unify(bound, p.to, p.to.c ? plain(a.to) : a.to); } if (p.k === "arr") return a.k === "arr" && unify(bound, p.of, a.of);
  if (p.k === "dep") { let c = a.k === "cls" ? a.d : null; const dig = (x) => { if (x.tmpl === p.tmpl) return x; for (const b of x.bases) { const r = dig(b.d); if (r) return r; } return null; }; c = c && dig(c); return !!c && p.args.every((q, i) => unify(bound, q, c.args[i])); } if (p.k === "mptr") return a.k === "mptr" && unify(bound, p.to, a.to) && (p.d.k ? true : true); if (p.k === "fn") return a.k === "fn" && unify(bound, p.ret, a.ret) && p.params.length === a.params.length && p.params.every((q, i) => unify(bound, q, a.params[i])); if (p.k === "val") return true; return true;
}
const END = { k: "end", v: "", line: 0, file: "" };
export const open = (t) => t.k === "tp" || t.k === "dep" || ((t.k === "ptr" || t.k === "ref") && open(t.to)) || (t.k === "arr" && open(t.of)) || (t.k === "fn" && (open(t.ret) || t.params.some(open))) || (t.k === "mptr" && open(t.to));

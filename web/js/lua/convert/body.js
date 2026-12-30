// The body of a function of C++ as lines of Lua.
import { T, ptr, cls, plain, value, key, layout, isInt, isNum, isVoid, isVec, isText, decay } from "./types.js";
import { Values, V, P, par, number, letters, strip, SKIP } from "./values.js";

const ENDS = new Set(["return", "break", "continue", "goto"]);
const each = (n, f) => { if (!n || typeof n !== "object") return; if (Array.isArray(n)) { for (const x of n) each(x, f); return; } if (typeof n.k !== "string") return; if (f(n) === false) return; if (n.k === "decl") { for (const v of n.vars) { each(v.init, f); each(v.args, f); } return; } if (n.k === "declared") { each(n.v.init, f); return; } for (const [k, v] of Object.entries(n)) if (!SKIP.has(k)) each(v, f); };
export { each };
/** Whether nothing after this statement runs. */
const over = (s) => !!s && (ENDS.has(s.k) || (s.k === "block" && over(s.list.at(-1))) || (s.k === "if" && !!s.no && over(s.yes) && over(s.no)));
const wrapped = (lines) => { const l = lines.at(-1); return l && /^(return|break)\b/.test(l) ? [...lines.slice(0, -1), `do ${l} end`] : lines; };

/** "local x = nil" and what x gets at once, in one line. */
function joined(lines) {
  const l = lines.flatMap((x) => x.split("\n")), out = [], indent = (s) => /^ */.exec(s)[0].length, plain_ = /^ *local (\w+)(?: = (?:nil|true|false|-?[\w.]+))?$/; for (let i = 0; i < l.length; i++) {
    const m = plain_.exec(l[i]); if (!m || /\blocal function\b/.test(l[i])) { out.push(l[i]); continue; } const n = m[1], here = indent(l[i]), has = new RegExp(`\\b${n}\\b`); let j = i + 1; while (j < l.length && indent(l[j]) === here && !has.test(l[j]) && (plain_.test(l[j]) || /^ *(--|(local )?\w+ = )/.test(l[j]))) j++;
    const a = j < l.length && indent(l[j]) === here ? /^ *(\w+) = (.*)$/.exec(l[j]) : null; if (a && a[1] === n && !has.test(a[2])) { l[j] = `${" ".repeat(here)}local ${n} = ${a[2]}`; continue; } out.push(l[i]);
  } return out;
}

export class Body extends Values {
  line(s) { if (!s.startsWith("--") && s) for (let i = this.o.length - 1; i >= 0; i--) { const l = this.o[i]; if (l.startsWith("--") || !l) continue; if (/^return\b/.test(l) && !l.includes("\n")) this.o[i] = `do ${l} end`; break; } this.o.push(s); }

  // ---- Names
  /** A name nobody uses here. */
  fresh(name) { let n = this.clean(name); const used = (x) => this.scopes.some((s) => s.has(x)) || this.taken.has(x) || (this.fn?.hoist && this.fn.all.has(x)); if (used(n)) { const base = n.replace(/\d+$/, "") || n; let i = 2; while (used(`${base}${i}`)) i++; n = `${base}${i}`; } this.scopes.at(-1).add(n); this.fn?.all.add(n); this.locals.add(n); return n; }
  /** A label is known by the whole function. */
  label(name) { let n = name, i = 2; while (this.fn.labels.has(n)) n = `${name}${i++}`; this.fn.labels.add(n); return n; }
  bind(d, lua, mode, more) { this.fn.vars.set(d, { lua, mode, ...more }); }
  /** The variables something in the function changes after they are made. */
  changes(d) { const f = this.fn; if (!f) return true; if (!f.writes) { f.writes = new Set(); const root = (e) => { e = strip(e); while (["member", "index"].includes(e.k) && !e.arrow) e = strip(e.a); return e.k === "name" ? e.decls[0] : null; }; each(f.tree, (n) => { if (n.k === "asg") f.writes.add(root(n.a)); else if (n.k === "post" || (n.k === "un" && (n.op === "++" || n.op === "--"))) f.writes.add(root(n.a)); else if (n.k === "call" && strip(n.f).k === "member") f.writes.add(root(strip(n.f).a)); else if (n.k === "asm") f.asm = true; }); } return f.asm || f.writes.has(d); }
  changedIn(d, tree) { let r = false; each(tree, (n) => { if (r) return false; const w = n.k === "asg" ? n.a : n.k === "post" || (n.k === "un" && ["++", "--", "&"].includes(n.op)) ? n.a : null; if (w) { let e = strip(w); while (["member", "index"].includes(e.k) && !e.arrow) e = strip(e.a); if (e.k === "name" && e.decls[0] === d) r = true; } if (n.k === "asm") r = true; }); return r; }

  // ---- Comments
  comments(t) { for (const c of t?.c || []) this.comment(c); }
  comment(c) {
    const l = commentLines(c.v); if (!l.length) return; if (!c.own && this.o.length && l.length === 1) { const last = this.o.at(-1); if (last && !last.startsWith("--") && !last.includes("\n") && !/ -- /.test(last) && last.length + l[0].length < 150) { this.o[this.o.length - 1] = `${last} -- ${l[0]}`; return; } } for (const x of l) this.o.push(x ? `-- ${x}` : "--");
  }

  // ---- Statements
  block(s) { if (s.k === "block") { this.statements(s.list); this.comments(s.end); } else this.statements([s]); }
  statements(list) { let dead = false; for (const s of list) { if (dead) { let reach = false; each(s, (n) => { if (n.k === "label") reach = true; }); if (!reach) continue; } dead = false; this.comments(s.at); this.statement(s); if (over(s)) dead = true; } }
  statement(s) { const f = this[`$${s.k}`]; if (!f) { this.problem(`"${s.k}" cannot be translated`, s.at); return; } f.call(this, s); }
  $empty() {}
  $block(s) { const l = this.apart(() => this.block(s)); if (!l.length) return; if (l.some((x) => /^local /.test(x)) || /^return\b/.test(l.at(-1))) { this.line("do"); this.inside(l); this.line("end"); } else for (const x of l) this.line(x); }
  $expr(s) { this.effect(s.e); }
  $decl(s) { for (const v of s.vars) this.declare(v, s.at); }
  $if(s) {
    const c = this.condition(s.c); if (c.n !== undefined) { const b = c.n ? s.yes : s.no; if (b) this.$block(b); return; } const yes = this.apart(() => this.block(s.yes)), no = s.no ? this.apart(() => this.block(s.no)) : []; if (!yes.length && !no.length) { this.finish(c); return; } if (!yes.length) { this.line(`if ${this.not(c).s} then`); this.inside(no); this.line("end"); return; }
    this.line(`if ${c.s} then`); this.inside(yes); if (no.length) { const one = s.no.list.length === 1 && s.no.list[0].k === "if" && no[0].startsWith("if ") && no.at(-1) === "end"; if (one) { this.o.push(`else${no[0]}`); this.o.push(...no.slice(1, -1)); } else { this.line("else"); this.inside(no); } } this.line("end");
  }
  /** What is repeated: the body, where "continue" goes and what comes after it. */
  round(body, step) {
    const way = { k: "loop", cont: null }; this.fn.flow.push(way); const lines = this.apart(() => this.block(body)); this.fn.flow.pop(); const after = step ? this.apart(step) : []; if (way.cont && !after.length) return [...wrapped(lines), `::${way.cont}::`];
    if (way.cont) return ["do", ...lines.map((l) => (l ? `  ${l}` : l)), "end", `::${way.cont}::`, ...after]; return after.length ? [...wrapped(lines), ...after] : lines;
  }
  while(c, body, step) { let v = null; const before = c ? this.apart(() => { v = this.condition(c); }) : []; if (v?.n === 0) return; const lines = this.round(body, step); if (!v || v.n !== undefined || before.length) { this.line("while true do"); if (v && v.n === undefined) this.inside([...before, `if ${this.not(v).s} then break end`]); } else this.line(`while ${v.s} do`); this.inside(lines); this.line("end"); }
  $while(s) { if (s.c.k === "declared") { const lines = this.apart(() => { const v = this.condition(s.c); this.line(`if ${this.not(v).s} then break end`); this.o.push(...this.round(s.body)); }); this.line("while true do"); this.inside(lines); this.line("end"); return; } this.while(s.c, s.body); }
  $do(s) { let c; const lines = this.round(s.body), before = this.apart(() => { c = this.condition(s.c); }); if (c.n === 0 && !lines.some((l) => /\bbreak\b|::/.test(l))) { this.line("do"); this.inside(lines); this.line("end"); return; } this.line("repeat"); this.inside(before.length ? [...wrapped(lines), ...before] : lines.at(-1)?.startsWith("::") ? ["do", ...lines.slice(0, -1).map((l) => (l ? `  ${l}` : l)), "end", lines.at(-1)] : wrapped(lines)); this.line(c.n !== undefined ? `until ${c.n ? "false" : "true"}` : `until ${this.not(c).s}`); }
  $for(s) {
    if (this.counted(s)) return; this.scopes.push(new Set()); if (s.init) this.statement(s.init); this.while(s.c, s.body, s.step ? () => this.effect(s.step) : null); this.scopes.pop();
  }
  /** for i = 0, n - 1 do: when nothing changes the counter and its end while it goes. */
  counted(s) {
    if (s.init?.k !== "decl" || s.init.vars.length !== 1 || !s.c || !s.step) return false; const d = s.init.vars[0], c = strip(s.c), st = strip(s.step), is = (e) => e && strip(e).k === "name" && strip(e).decls[0] === d; if (!isInt(d.t) || !d.init || d.box || d.static || c.k !== "bin" || !["<", "<=", ">", ">="].includes(c.op) || !is(c.a)) return false;
    let by = null; if ((st.k === "post" || st.k === "un") && is(st.a)) by = st.op === "++" ? 1 : st.op === "--" ? -1 : null; else if (st.k === "asg" && is(st.a) && ["+=", "-="].includes(st.op)) { const n = this.cxx.constant(st.b); by = n > 0 ? (st.op === "+=" ? n : -n) : null; } if (!by || (by > 0) !== (c.op[0] === "<")) return false; if (this.changedIn(d, s.body) || !this.still(c.b, s.body)) return false;
    const [from, to] = this.several([() => this.cut(this.conv(this.ev(d.init), d.t)), () => this.ev(c.b)]); if (!isInt(to.t)) return false; const end = this.cut(to), whole = c.op.length === 2, last = whole ? end.s : end.n !== undefined ? number(end.n - Math.sign(by), T.long) : `${par(end, P.add)} ${by > 0 ? "-" : "+"} 1`; this.scopes.push(new Set()); const n = this.fresh(d.name); this.bind(d, n, "plain", { r: by > 0 && from.n >= 0 ? [from.n, 0x7fffffff] : undefined }); const lines = this.round(s.body); this.scopes.pop();
    this.line(`for ${n} = ${from.s}, ${last}${by === 1 ? "" : `, ${by}`} do`); this.inside(lines); this.line("end"); return true;
  }
  /** Whether a value stays the same while something runs. */
  still(e, body) { e = strip(e); if (this.cxx.constant(e) !== null || e.k === "sizeof") return true; if (e.k === "name") { const d = e.decls[0]; return d.d === "var" && !d.field && !!this.fn.vars.get(d) && !d.box && d.t.k !== "ref" && !this.changedIn(d, body); } if (e.k === "bin") return this.still(e.a, body) && this.still(e.b, body); if (e.k === "cast") return this.still(e.e, body); return false; }
  $break(s) { const f = this.fn.flow.at(-1); if (!f) { this.problem('"break" is not in a loop', s.at); return; } if (f.k === "loop") this.line("break"); else this.line(`goto ${(f.brk ||= this.label("done"))}`); }
  $continue(s) { const f = this.fn.flow.findLast((x) => x.k === "loop"); if (!f) { this.problem('"continue" is not in a loop', s.at); return; } this.line(`goto ${(f.cont ||= this.label("continue"))}`); }
  /** A label can have a name that is a word of Lua, such as "end". */
  tag(n) { return this.keyword(n) ? `${n}_` : n; }
  $goto(s) { this.line(`goto ${this.tag(s.name)}`); }
  $label(s) { this.line(`::${this.tag(s.name)}::`); }
  $return(s) {
    const f = this.fn.f, t = f.t.ret, end = this.fn.gives ? `return ${this.fn.gives}` : "return"; if (!s.e || isVoid(t)) { if (s.e) this.effect(s.e); this.line(end); return; } if (s.e.k === "list") { this.line(`return ${isVec(value(t)) ? this.vecOf(s.e.items.map((x) => this.ev(x)), s.at).s : this.make(t, [], { list: this.tableOf(s.e, t, s.at), at: s.at }).s}`); return; } this.line(`return ${this.answer(this.ev(s.e), t, s.at)}`);
  }
  answer(v, t, at) { if (t.k === "ref") { const u = t.to; if ((u.k === "cls" && !isVec(u)) || u.k === "arr") return this.conv(v, u, { at }).s; return this.place(v); } const x = this.conv(v, t, { at }); if (t.k === "cls" && !isVec(t)) return x.temp || x.own ? x.s : this.copied(x, t).s; return this.cut(x).s; }
  $asm(s) { this.assembly(s); }
  $case(s) { this.problem('"case" is not at the first level of its switch', s.at); }
  $default(s) { this.problem('"default" is not at the first level of its switch', s.at); }

  $switch(s) {
    const parts = [], first = []; let now = null; for (const x of s.body.list) { if (x.k === "case" || x.k === "default") { if (!now || now.list.length) parts.push((now = { cases: [], all: false, list: [], at: x.at })); if (x.k === "default") now.all = true; else now.cases.push(x.e); } else if (now) now.list.push(x); else first.push(x); }
    for (const x of first) if (x.k === "decl") this.statement(x); const v = this.simple(this.cut(this.ev(s.c)), "case"), same = (e) => this.relation("==", v, this.ev(e), s.at), test = (p) => p.cases.map(same).reduce((a, b) => (a ? V(`${a.s} or ${b.s}`, P.or, T.bool) : b), null);
    for (const [i, p] of parts.entries()) { const cut = (l) => { const e = l.at(-1); if (e?.k === "break") return [l.slice(0, -1), true]; if (e?.k === "block") { const [m, r] = cut(e.list); return r ? [[...l.slice(0, -1), { ...e, list: m }], true] : [l, over(e)]; } return [l, over(e)]; }; [p.lines, p.ended] = cut(p.list); p.falls = !p.ended && i < parts.length - 1; }
    const way = { k: "switch", brk: null }; this.fn.flow.push(way);
    if (!parts.some((p) => p.falls)) {
      const rest = parts.find((p) => p.all), list = parts.filter((p) => !p.all); let open = false; for (const p of list) { const c = test(p), lines = this.apart(() => { this.comments(p.at); this.statements(p.lines); }); this.o.push(`${open ? "elseif" : "if"} ${c.s} then`); this.inside(lines); open = true; }
      if (rest) { const lines = this.apart(() => { this.comments(rest.at); this.statements(rest.lines); }); if (!open) { this.line("do"); this.inside(lines); open = true; } else if (lines.length) { this.o.push("else"); this.inside(lines); } } if (open) this.o.push("end");
    } else {
      const names = parts.map((p) => this.label(p.all ? "otherwise" : "case")); let open = false; for (const [i, p] of parts.entries()) if (p.cases.length && !p.all) { this.o.push(`${open ? "elseif" : "if"} ${test(p).s} then`, `  goto ${names[i]}`); open = true; } const rest = parts.findIndex((p) => p.all), out = rest >= 0 ? names[rest] : (way.brk ||= this.label("done")); this.o.push(...(open ? ["else", `  goto ${out}`, "end"] : [`goto ${out}`]));
      for (const [i, p] of parts.entries()) { this.o.push(`::${names[i]}::`); const lines = this.apart(() => { this.comments(p.at); this.statements(p.lines); if (p.ended && !over(p.lines.at(-1)) && i < parts.length - 1) this.line(`goto ${(way.brk ||= this.label("done"))}`); }); if (lines.length) { this.o.push("do"); this.inside(lines); this.o.push("end"); } }
    }
    this.fn.flow.pop(); if (way.brk) this.o.push(`::${way.brk}::`);
  }

  // ---- Variables
  declare(d, at) {
    let t = d.t; if (d.extern && !d.init) return; if (d.static) { this.once(d, at); return; } const e = d.init || (d.args?.length === 1 ? d.args[0] : null), named = (s, mode, more) => { if (d.early) { const n = this.fn.vars.get(d).lua; this.line(`${n} = ${s}`); return n; } const n = this.fresh(d.name); this.line(`local ${n} = ${s}`); this.bind(d, n, mode, more); return n; };
    if (t.k === "ref") {
      const u = t.to; if (!e) { this.problem(`"${d.name}" refers to nothing`, at); return; } const v = this.ev(e); if ((u.k === "cls" && !isVec(u)) || u.k === "arr") { named(this.conv(v, u.k === "arr" ? ptr(u.of) : u, { at }).s, "obj"); return; } if (v.fns) { named(this.functionAs(v, u, at).s, "plain"); return; }
      const same = v.at && (key(plain(v.t)) === key(plain(u)) || (isVec(v.t) && isVec(u))); if (same && !(u.c && v.local && !v.q)) named(v.at(), "ptr"); else named(this.cut(this.conv(v, u, { at })).s, "plain"); return;
    }
    if (t.k === "arr") { named(this.listOf(d, "temp", at), "obj"); return; }
    if (t.k === "cls" && !isVec(t)) { this.hint = d.name; let v; if (d.init?.k === "list") v = this.make(t, [], { list: this.tableOf(d.init, t, at), at }); else if (d.init) { v = this.conv(this.ev(d.init), t, { at }); if (!v.temp) v = this.copied(v, t); } else v = this.make(t, this.several((d.args || []).map((x) => () => this.ev(x))), { at }); this.hint = null; named(v.s, "obj", { own: true }); return; }
    if (t.k === "mptr" && t.to.k === "fn") { const v = e ? this.conv(this.ev(e), t, { at }) : null; named(v?.temp ? v.s : v ? `${this.help("copyOf")}("s32[3]", ${v.s})` : `${this.lib("cpp")}.temp("s32[3]")`, "obj"); return; }
    let v = null; if (d.init?.k === "list") v = isVec(t) ? this.vecOf(d.init.items.map((x) => this.ev(x)), at) : this.conv(this.ev(d.init.items[0] || { k: "num", v: 0, t: T.int }), t, { at }); else if (isVec(t) && d.args?.length) v = this.vecOf(this.several(d.args.map((x) => () => this.ev(x))), at); else if (e) v = this.cut(this.conv(this.ev(e), t, { at }));
    if (d.box) { const n = named(`${this.lib("cpp")}.temp("${this.say(plain(t))}"${v && v.s !== "nil" && v.n !== 0 && v.s !== "vec(0, 0, 0)" ? `, ${v.s}` : ""})`, "box"); void n; return; } named((v || this.zero(plain(t))).s, "plain", { r: v && !this.changes(d) ? (v.n !== undefined ? [v.n, v.n] : v.r) : undefined });
  }
  /** The memory of a list with what it begins with. */
  listOf(d, how, at) { const t = d.t, s = d.init ? this.tableOf(d.init, t, at) : null, v = `${this.lib("cpp")}.${how}(${this.kindOf(t)}${s && s !== "{}" ? `, ${s}` : ""})`; let u = t; while (u.k === "arr") u = u.of; if (!s && u.k === "cls" && !isVec(u) && this.work(u.d) !== "none") { const n = this.fresh("list"); this.line(`local ${n} = ${v}`); this.eachMade(u === t.of ? n : `${this.lib("cpp")}.cast("${this.say(ptr(u))}", ${n})`, V(String(this.count(t)), P.lit, T.int, { n: this.count(t) }), u.d); return n; } return v; }
  count(t) { return t.k === "arr" ? t.n * this.count(t.of) : 1; }
  /** A variable that stays from one call to the next. */
  once(d, at) { this.global(d, at); if (!d.later) return; const g = this.globals.get(d); if (!g.guard) return; const lines = this.apart(() => { this.line(`${g.guard} = true`); this.startOf(d, g); }); this.line(`if not ${g.guard} then`); this.inside(lines); this.line("end"); }
  variable(d, at) { const i = this.fn?.vars.get(d); if (i && !d.early && !i.param && !this.scopes.some((s) => s.has(i.lua))) { d.early = true; this.dirty = true; } const v = super.variable(d, at); if (i?.own) v.own = true; return v; }

  // ---- A whole function
  /** Its lines; again when something about its variables was learnt on the way. */
  written(f, make) { let lines = []; for (let i = 0; i < 12; i++) { this.dirty = false; this.problems.length = this.settled; lines = make(); if (!this.dirty) break; } this.settled = this.problems.length; return lines; }
  open(f, tree) { this.scopes = [new Set(["self"])]; this.o = []; let hoist = false; each(tree, (n) => { if (n.k === "goto") hoist = true; }); this.fn = { f, tree, vars: new Map(), flow: [], labels: new Set(), all: new Set(), hoist }; each(tree, (n) => { if (n.k === "label") this.fn.labels.add(this.tag(n.name)); }); }
  parameters(f) {
    const names = []; f.t.params.forEach((t, i) => { const p = f.params[i], n = this.fresh(p.name || `a${i + 1}`), u = value(t); names.push(n); const far = (u.k === "cls" && !isVec(u)) || u.k === "arr" || u.k === "mptr"; const mode = far ? "obj" : t.k === "ref" && !this.asValue(f, i) ? "ptr" : "plain"; if (mode === "plain" && p.box) { this.o.push(`local ${n} = ${this.lib("cpp")}.temp("${this.say(plain(u))}", ${n})`); this.bind(p, n, "box", { param: true }); } else this.bind(p, n, mode, { param: true }); }); if (f.t.va) { const n = this.fresh("more"); this.fn.values = n; names.push(n); } return names;
  }
  close(lines) {
    const f = this.fn; while (/^return$/.test(lines.at(-1) || "")) lines.pop(); lines = joined(lines); const early = [...f.vars].filter(([d]) => d.early); void early; if (!f.hoist) return lines; const names = [], out = lines.map((l) => l.split("\n").map((x) => { const m = /^(\s*)local (\w+)( = .*)?$/s.exec(x); if (!m) return x; if (!names.includes(m[2])) names.push(m[2]); return `${m[1]}${m[2]}${m[3] || " = nil"}`; }).join("\n")); return names.length ? [`local ${names.join(", ")}`, ...out] : out;
  }
  /** Variables used where Lua no longer has them begin with the function. */
  early(tree) { each(tree, (n) => { if (n.k !== "decl" && n.k !== "declared") return; for (const d of n.vars || [n.v]) if (d.early && !this.fn.vars.has(d)) { const t = d.t, u = value(t), n_ = this.fresh(d.name); this.o.push(`local ${n_}`); this.bind(d, n_, d.box ? "box" : (u.k === "cls" && !isVec(u)) || u.k === "arr" ? "obj" : t.k === "ref" ? "ptr" : "plain"); } }); }
}
export function commentLines(s) {
  s = letters(s) ?? s.replace(/[^\x00-\x7f]/g, "?"); const l = s.startsWith("//") ? [s.replace(/^\/\/+[!<]?/, "")] : s.slice(2, -2).split(/\r?\n/).map((x) => x.replace(/^\s*\*+(?!\/)/, "")); const out = l.map((x) => x.replace(/\s+$/, "").replace(/^\s/, "").replace(/\t/g, "  ")); while (out.length && !out[0].trim()) out.shift(); while (out.length && !out.at(-1).trim()) out.pop(); return out.every((x) => /^[\W_]*$/.test(x)) ? [] : out;
}
export { layout, isNum, isText, decay, cls };

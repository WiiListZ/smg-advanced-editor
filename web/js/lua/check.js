// Reads a script the way the game will: which name is which, what kind of thing everything can be, and
// every mistake that is certain before running it. Lua decides kinds while it runs, so only what can
// never work is an error; what is probably not meant is a warning.
import { placeOf, signatureOf, argumentsIn, memberOf, tableOf, typeError } from "./kamek.js";
import { assemble } from "./ppc.js";
import { EVENTS as OBJECT_EVENTS, MOD_EVENTS, EVENT_GIVES, OPTIONS, LIBS, GLOBALS, VECTOR, gameFunction, gameFunctionNames, takes } from "./api.js";

const NIL = 1, BOOL = 2, NUM = 4, STR = 8, VEC = 16, TAB = 32, FUNC = 64, OBJ = 128, THREAD = 256, ANY = 511;
export const KIND = { nil: NIL, bool: BOOL, num: NUM, str: STR, vec: VEC, tab: TAB, func: FUNC, obj: OBJ, thread: THREAD, any: ANY, word: STR, spot: VEC | OBJ, code: STR | NUM | OBJ };
const SAID = [[NIL, "nothing (nil)"], [BOOL, "true or false"], [NUM, "a number"], [STR, "a text"], [VEC, "a vec"], [TAB, "a table"], [FUNC, "a function"], [OBJ, "an object"], [THREAD, "a coroutine"]];
const said = (t) => { const l = SAID.filter(([k]) => t & k).map(([, s]) => s); return !l.length ? "nothing (nil)" : l.length > 3 ? "something else" : l.join(" or "); };
const near = (word, list) => {
  let best = null, score = 3; const a = word.toLowerCase();
  for (const x of list) { const b = x.toLowerCase(), d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); const n = d[a.length][b.length]; if (n < score && n <= (a.length < 5 ? 1 : 2)) { score = n; best = x; } }
  return best;
};
const hint = (word, list) => { const n = near(word, list); return n ? `. Did you mean "${n}"?` : ""; };
export const goodName = (name) => /^[A-Za-z]\w{1,39}$/.test(name);
const header = (s) => (s.k === "do-call" && s.call.k === "call" && s.call.of.k === "name" && ["object", "mod"].includes(s.call.of.name) && s.call.args[0]?.k === "table" ? s.call.of.name : null);
const NO_SELF = 'This script is not an object, so it has no "self": let the others give it to a function';
const has = Object.hasOwn, literal = (e) => e.k === "number" || e.k === "string" || e.k === "bool" ? e.v : undefined;
const ABSENT = { io: "The game has no files to read or write", debug: "\"debug\" is not available in the game", package: "Use require(\"name\") to use another script", load: "The game cannot read new Lua text while it runs", loadstring: "The game cannot read new Lua text while it runs", dofile: "Use require(\"name\") to use another script", loadfile: "Use require(\"name\") to use another script", _ENV: "\"_ENV\" is not available: use _G" };
const ASIDE = new Set(["at", "sym", "direct", "fn", "up", "kinds", "gives", "member", "event", "attr"]);
const children = (x, f) => { for (const key in x) { if (ASIDE.has(key)) continue; const v = x[key]; if (Array.isArray(v)) v.forEach((y) => { if (y && typeof y === "object") f(y); }); else if (v && typeof v === "object") f(v); } };

/** modules: names of the scripts that can be used with require. → { errors, warnings, info, slots, events, uses } */
export function check(name, tree, { modules = null } = {}) {
  const errors = [], warnings = [], marks = new Set();
  const put = (list, at, message) => { const key = `${at.line}:${at.col}`; if (marks.has(key + message) || (list === errors && marks.has(`!${key}`))) return; marks.add(key + message); if (list === errors) marks.add(`!${key}`); list.push({ message, line: at.line || 1, col: at.col || 1, end: at.end || (at.col || 1) + 1 }); };
  const wrong = (at, message) => put(errors, at, message), warn = (at, message) => put(warnings, at, message);
  const options = Object.fromEntries(Object.entries(OPTIONS).filter(([, o]) => o[0] !== "args").map(([k, o]) => [k, o[1]])), argList = [], uses = new Set(), isModule = tree.body.at(-1)?.k === "return" && tree.body.at(-1).values.length > 0, isMod = tree.body.some((s) => header(s) === "mod"), EVENTS = isMod ? MOD_EVENTS : OBJECT_EVENTS;
  let described = false, slots = 0;

  // ---- What the object is
  const describe = (s) => {
    if (described) wrong(s, isMod ? "A script is either an object or a script of the mod, and says it once" : "The object is described twice"); described = true; s.skip = true;
    if (header(s) === "mod") { if (isModule) wrong(s, 'A script that ends with "return" is used by others'); const t = s.call.args[0]; if (s.call.args.length !== 1 || t.k !== "table" || t.items.length) wrong(s, "Write mod {}"); return; }
    if (isModule) wrong(s, "A script that ends with \"return\" is used by others and is not an object");
    const t = s.call.args[0]; if (s.call.args.length !== 1 || t.k !== "table") { wrong(s, 'Write object { model = "…", solid = true }'); return; }
    for (const it of t.items) {
      if (!it.key) { wrong(it.value, "Each thing here needs a name, such as model = …"); continue; }
      const o = has(OPTIONS, it.key) ? OPTIONS[it.key] : null; if (!o) { wrong(it.at, `"${it.key}" is not known here${hint(it.key, Object.keys(OPTIONS)) || `. Known: ${Object.keys(OPTIONS).join(", ")}`}`); continue; }
      if (o[0] === "args") {
        if (it.value.k !== "table") { wrong(it.value, "Write args = { speed = 10 }"); continue; }
        for (const a of it.value.items) {
          const v = a.key ? literal(a.value) : undefined;
          if (!a.key || v === undefined || typeof v === "string") wrong(a.at || a.value, "Give each one a name and its usual value, a number or true or false: speed = 10");
          else if (argList.length >= 8) wrong(a.at, "An object has 8 of these at most"); else if (argList.some((x) => x.name === a.key)) wrong(a.at, `"${a.key}" is there twice`);
          else { if (typeof v === "number" && !Number.isInteger(v)) warn(a.value, "The level can only store whole numbers here"); argList.push({ name: a.key, value: v }); }
        }
        continue;
      }
      if (Array.isArray(o[1]) && it.value.k === "table") { const l = it.value.items.map((x) => literal(x.value)); if (l.some((x) => typeof x !== "string")) wrong(it.value, `"${it.key}" must be texts: ${it.key} = { "…", "…" }`); else options[it.key] = l; continue; }
      const v = literal(it.value), kind = { string: "str", number: "num", boolean: "bool" }[typeof v]; if (Array.isArray(o[1]) && typeof v === "string") { options[it.key] = [v]; continue; }
      if (kind !== o[0]) wrong(it.value, `"${it.key}" must be ${said(KIND[o[0]])}`); else if (o[3] && !o[3].includes(v)) wrong(it.value, `"${v}" is not one of these: ${o[3].map((x) => `"${x}"`).join(", ")}`); else if (it.key === "model" && !/^\w+$/.test(v)) wrong(it.value, "The name of a model has letters, numbers and _ only"); else options[it.key] = v;
    }
  };

  // ---- Names: every one gets its place. A name written at the top belongs to the object and is remembered.
  const globals = new Map(), own = new Set(), missing = [], funcs = []; let scope = null, fn = null;
  const find = (n) => { for (let s = scope; s; s = s.up) if (s.names.has(n)) return s.names.get(n); return null; };
  const make = (at, n, extra = {}) => { const top = !fn && !scope.up, sym = { name: n, at, kind: top ? "env" : "local", type: 0, writes: 0, reads: 0, ...extra }; if (top) sym.slot = slots++; else sym.fn = fn; if (scope.names.has(n) && top && !extra.func) warn(at, `"${n}" is already there: this makes a second one`); scope.names.set(n, sym); return sym; };
  const global = (n) => { if (!globals.has(n)) globals.set(n, { name: n, kind: "env", global: true, slot: slots++, type: NIL, writes: 0, reads: 0 }); return globals.get(n); };
  const inside = (f) => { scope = { up: scope, names: new Map() }; f(); scope = scope.up; };
  const reach = (sym) => { sym.reads++; if (sym.kind === "local" && sym.fn !== fn) sym.captured = true; return sym; };
  const libOf = (e) => e.k === "name" && !e.sym && has(LIBS, e.name) && !find(e.name) && !globals.has(e.name) ? e.name : null;
  const need = (x) => { for (const u of x?.uses || []) uses.add(u); };
  const names = () => { const out = [...globals.keys(), ...Object.keys(LIBS), ...Object.keys(GLOBALS), "args", "shared", "kept"]; for (let s = scope; s; s = s.up) out.push(...s.names.keys()); return out; };
  const read = (e, called = false) => {
    if (!e) return;
    switch (e.k) {
      case "name": {
        const s = find(e.name); if (s) { e.sym = reach(s); if (!called) s.loose = true; return; }
        if (e.name === "self") { if (isModule || isMod) wrong(e, NO_SELF); e.isSelf = true; return; }
        if (has(LIBS, e.name)) { e.lib = e.name; return; }
        if (e.name === "_G") { e.lib = e.name; return; }
        if (e.name === "MR") { wrong(e, "Call the function at once: MR.name(…)"); return; }
        missing.push({ e, called, names: null, fn }); return;
      }
      case "field": {
        const lib = e.of.k === "name" ? e.of.name === "self" && !find("self") ? "self" : libOf(e.of) : null;
        if (lib && lib !== "args" && lib !== "shared" && lib !== "kept" && !globals.has(lib)) {
          const x = has(LIBS[lib], e.name) ? LIBS[lib][e.name] : null; read(e.of);
          if (x) { need(x); if (x.t) e.direct = { key: `${lib}.${e.name}`, x, self: lib === "self", put: !!x.put }; else e.member = x; } else if (lib !== "self") wrong(e.at, `${lib} has no "${e.name}"${hint(e.name, Object.keys(LIBS[lib]))}`); else missing.push({ e, own: true }); return;
        }
        read(e.of); if (has(LIBS.self, e.name)) need(LIBS.self[e.name]); return;
      }
      case "index": read(e.of); read(e.i); return;
      case "func": func(e); return;
      case "method": {
        const lib = e.of.k === "name" ? e.of.name === "self" && !find("self") ? "self" : libOf(e.of) : null, x = lib && has(LIBS[lib], e.name) ? LIBS[lib][e.name] : null;
        read(e.of); e.args.forEach((a) => read(a)); if (has(LIBS.self, e.name)) need(LIBS.self[e.name]);
        if (lib === "self") { if (x && !x.t) e.direct = { key: `self.${e.name}`, x, self: true }; else if (x) wrong(e.at, `Write "self.${e.name}" without the brackets`); else missing.push({ e, own: true, method: true }); }
        else if (lib && x && !x.t) wrong(e.at, `Write "${lib}.${e.name}(…)", with a dot`); else if (lib && !["shared", "args", "kept"].includes(lib)) wrong(e.at, `${lib} has no "${e.name}"${hint(e.name, Object.keys(LIBS[lib]))}`);
        return;
      }
      case "call": {
        const o = e.of; e.args.forEach((a) => read(a));
        if (o.k === "name" && !find(o.name)) {
          if (has(GLOBALS, o.name)) { missing.push({ e: o, call: e }); return; }
          if ((o.name === "object" || o.name === "mod") && !globals.has(o.name)) { wrong(e, `${o.name} { … } goes at the top of the script, outside the functions`); return; }
          read(o, true); return;
        }
        if (o.k === "field" && o.of.k === "name" && !find(o.of.name)) {
          const lib = o.of.name === "MR" ? "MR" : o.of.name === "self" ? "self" : libOf(o.of);
          if (lib === "MR") { const f = gameFunction(o.name, e.args.length); if (!f) wrong(o.at, `The game has no function "${o.name}"${hint(o.name, gameFunctionNames())}`); else if (!f.x) wrong(e, `MR.${o.name} takes ${f.counts} values`); else e.direct = { key: f.key, x: f.x, forms: f.forms }; return; }
          if (lib && !["shared", "args", "kept"].includes(lib) && !globals.has(lib)) {
            const x = has(LIBS[lib], o.name) ? LIBS[lib][o.name] : null;
            if (x?.t && !(KIND[x.t] & FUNC)) { read(o.of); wrong(o.at, `Write "${lib}.${o.name}" without the brackets`); return; }
            if (x && lib === "self") { read(o.of); if (!(e.args[0]?.isSelf || e.args[0]?.k === "name" && e.args[0].name !== "self")) { wrong(o.at, `Write "self:${o.name}(…)", with a colon`); return; } need(x); return; }
            if (x) { need(x); e.direct = { key: `${lib}.${o.name}`, x }; return; }
          }
        }
        read(o, true); return;
      }
    }
    children(e, (x) => { if (x.k) read(x); else if (x.value) { if (x.index) read(x.index); read(x.value); } });
  };
  const write = (x, func = null) => {
    if (x.k === "name") {
      const s = find(x.name); if (s) { x.sym = s; s.writes++; if (s.kind === "local" && s.fn !== fn) { s.captured = true; } if (s.attr) wrong(x, `"${x.name}" is <${s.attr}>: it cannot be changed`); if (s.loop) warn(x, "Changing the counter of a \"for\" does not change how often it repeats"); return; }
      if (x.name === "self" || x.name === "args" || has(LIBS, x.name) || has(GLOBALS, x.name) || x.name === "object") { wrong(x, func ? `"${x.name}" is already the name of something the game gives you` : `"${x.name}" cannot be changed: it is something the game gives you. Choose another name, or write "local" before it`); return; }
      const g = global(x.name); x.sym = g; g.writes++; if (fn) g.inside = (g.inside || 0) + 1; return;
    }
    if (x.k === "field") { if (x.of.k === "name" && x.of.name === "self" && !find("self")) { x.of.isSelf = true; const a = has(LIBS.self, x.name) ? LIBS.self[x.name] : null; if (a) { if (!a.t) { wrong(x.at, `"self:${x.name}" is something the object already does: choose another name`); return; } if (!a.put) wrong(x.at, `"self.${x.name}" can be read but not changed`); need(a); x.direct = { key: `self.${x.name}`, x: a, self: true, put: !!a.put }; return; } own.add(x.name); if (isModule || isMod) wrong(x.of, NO_SELF); return; } own.add(x.name); }
    read(x); if (x.direct && !x.direct.put) wrong(x, `"${x.of.name}.${x.name}" can be read but not changed`); if (x.member) wrong(x, `"${x.of.name}.${x.name}" cannot be changed`);
    if (x.k === "field" && x.of.sym && ["x", "y", "z"].includes(x.name)) x.of.sym.writes++; // a vec is a value: a part of it changes the name it is in
    if (x.k === "field" && x.of.lib === "args") wrong(x, "What is set on the object in the level cannot be changed: copy it into a local first");
    if (x.k === "field" && x.of.direct && ["x", "y", "z"].includes(x.name) && !x.of.direct.put) wrong(x, `"${x.of.of.name}.${x.of.name}" can be read but not changed`);
  };
  const func = (node, event = null) => {
    const up = fn; fn = node; node.up = up; node.returns = 0; funcs.push(node); node.event = event;
    inside(() => { node.params.forEach((p, i) => { p.sym = make(p, p.name, { param: i, hidden: p.hidden }); }); node.body.forEach(statement); }); fn = up;
  };
  let loops = 0;
  const loop = (f) => { loops++; inside(f); loops--; };
  const block = (body) => inside(() => body.forEach(statement));
  const labels = (body) => body.filter((s) => s.k === "label").map((s) => s.name);
  const statement = (s, i, all) => {
    s.fn = fn; s.loops = loops;
    switch (s.k) {
      case "local": s.values.forEach((v) => read(v)); s.names.forEach((n, i) => { n.sym = make(n, n.name, { attr: n.attr, empty: !s.values.length, func: s.names.length === 1 && s.values[0]?.k === "func" ? s.values[0] : null }); if (n.sym.func) n.sym.func.title ||= n.name; }); return;
      case "localfunc": s.sym = make(s.at, s.name, { func: s.func }); func(s.func); return;
      case "function": {
        const top = !fn && !scope.up, event = top && s.name && has(EVENTS, s.name) ? s.name : null;
        if (s.name && globals.get(s.name)?.func && top) { wrong(s.at, `"${s.name}" is already written at line ${globals.get(s.name).func.line}`); return; }
        write(s.target, s.func); if (s.name && s.target.sym) { s.target.sym.func ??= s.func; s.target.sym.at ??= s.at; } func(s.func, event); return;
      }
      case "assign": s.values.forEach((v) => read(v)); s.targets.forEach((x, i) => { write(x); if (x.k === "name" && s.targets.length === 1 && s.values[0]?.k === "func" && x.sym) { s.values[0].title ||= x.name; if (!fn && has(EVENTS, x.name)) s.values[0].event = x.name; if (!x.sym.func && x.sym.global) x.sym.func = s.values[0]; } }); return;
      case "do-call": if (!fn && !scope.up && header(s)) { describe(s); return; } if (!fn && !scope.up) s.call.top = true; read(s.call); return;
      case "do": block(s.body); return;
      case "if": s.parts.forEach((p) => { read(p.test); block(p.body); }); if (s.other) block(s.other); return;
      case "while": read(s.test); loop(() => s.body.forEach(statement)); return;
      case "repeat": loop(() => { s.body.forEach(statement); read(s.test); }); return;
      case "for": read(s.from); read(s.to); read(s.step); loop(() => { s.v.sym = make(s.v, s.v.name, { loop: true }); s.body.forEach(statement); }); return;
      case "each": s.list.forEach((e) => read(e)); loop(() => { s.names.forEach((n, i) => { n.sym = make(n, n.name, { each: i }); }); s.body.forEach(statement); }); return;
      case "return": if (fn) fn.returns++; s.values.forEach((v) => read(v)); return;
      case "break": if (!loops) wrong(s, '"break" must be inside a "while", "repeat" or "for"'); return;
      case "label": if (labels(all).filter((n) => n === s.name).length > 1) wrong(s, `The label "${s.name}" is there twice`); return;
    }
  };
  // Where "goto" can go: a label of its own block or of one around it, in the same function.
  const gotos = (body, around) => { const here = [...around, ...labels(body)]; body.forEach((s) => { if (s.k === "goto" && !here.includes(s.name)) wrong(s, `There is no label "::${s.name}::" that can be reached from here${hint(s.name, here)}`); for (const b of [s.body, s.other, ...(s.parts || []).map((p) => p.body)]) if (b) gotos(b, here); }); };
  inside(() => {
    tree.body.forEach(statement);
    for (const m of missing) { // names used before being seen: another function may create them
      const e = m.e;
      if (m.own) { if (!own.has(e.name)) { const near_ = hint(e.name, [...Object.keys(LIBS.self), ...own]); (near_ || m.method ? wrong : warn)(e.at, `self has no "${e.name}"${near_ || ". Give it one first, such as self." + e.name + " = 0"}`); } continue; }
      if (globals.has(e.name) && !m.call) { e.sym = globals.get(e.name); e.sym.reads++; if (!m.called) e.sym.loose = true; continue; }
      if (m.call) { if (globals.has(e.name)) { e.sym = globals.get(e.name); e.sym.reads++; } else { const x = GLOBALS[e.name]; need(x); m.call.direct = { key: e.name, x }; } continue; }
      if (has(GLOBALS, e.name)) { need(GLOBALS[e.name]); e.direct = { key: e.name, x: GLOBALS[e.name], value: true }; e.member = GLOBALS[e.name]; continue; }
      if (has(ABSENT, e.name)) { wrong(e, ABSENT[e.name]); continue; }
      const list = names(), h = hint(e.name, list); wrong(e, m.called ? `The function "${e.name}" does not exist${h}` : `"${e.name}" does not exist${h || `. Write "local ${e.name} = …" at the top of the script to keep it`}`);
    }
  });
  gotos(tree.body, []); for (const f of funcs) gotos(f.body, []);
  for (const f of funcs) { const seen = (body) => body.forEach((s) => { for (const n of [...(s.names || []).map((x) => x.sym), s.sym, s.v?.sym]) if (n) n.cell = n.kind === "local" && !!n.captured && n.writes > 0; for (const b of [s.body, s.other, ...(s.parts || []).map((p) => p.body)]) if (b) seen(b); }); f.params.forEach((p) => { p.sym.cell = !!p.sym.captured && p.sym.writes > 0; }); seen(f.body); f.cells = seen; }
  { const seen = (body) => body.forEach((s) => { for (const n of [...(s.names || []).map((x) => x.sym), s.sym, s.v?.sym]) if (n?.kind === "local") n.cell = !!n.captured && n.writes > 0; for (const b of [s.body, s.other, ...(s.parts || []).map((p) => p.body)]) if (b) seen(b); }); seen(tree.body); }

  // ---- Which functions take time
  const WAITS = 2, MAYBE = 1, taking = new Map();
  const takesTime = (x) => { // of a piece of the tree: 0 never, 1 perhaps (it calls something unknown), 2 for certain
    if (!x || typeof x !== "object") return 0; if (x.k === "func") return 0; let most = 0;
    if (x.k === "call" || x.k === "method") { const d = x.direct; if (d) most = d.x.wait ? WAITS : d.x.calls ? MAYBE : 0; else { const f = x.of.k === "name" && x.k === "call" ? x.of.sym?.func : null; most = f && x.of.sym.writes <= 1 ? ofFunc(f) : MAYBE; } }
    children(x, (y) => { most = Math.max(most, takesTime(y)); }); return most;
  };
  const ofFunc = (f) => { if (taking.has(f)) return taking.get(f); taking.set(f, 0); const n = f.body.reduce((m, s) => Math.max(m, takesTime(s)), 0); taking.set(f, n); return n; };

  // ---- Kinds: passes over everything until nothing new is learnt, then one that speaks.
  let changed = true, loud = false;
  const say = (at, message) => { if (loud) wrong(at, message); }, tell = (at, message) => { if (loud) warn(at, message); };
  const join = (sym, t) => { if (sym && (sym.type | t) !== sym.type) { sym.type |= t; changed = true; } };
  const known = (sym) => sym?.func && (sym.global ? sym.writes === 1 : !sym.writes) ? sym.func : null;
  const first = (l) => (l.length ? l[0] : NIL);
  /** The kinds a call gives back, one for each value; null when it is not known. */
  const results = (e) => {
    if (e.k === "dots") return null; const d = e.direct;
    if (d) { arguments_(e, d); return !d.x.r ? [] : d.x.r === "..." ? null : d.x.r.split(",").map((r) => r.endsWith("?") ? KIND[r.slice(0, -1)] | NIL : KIND[r]); }
    const sym = e.k === "call" && e.of.k === "name" ? e.of.sym : null, f = known(sym), ts = values(e.args);
    if (f) {
      if (!f.dots && ts.length > f.params.length && !ts.open) tell(e.args[f.params.length], `"${sym.name}" takes ${f.params.length ? `${f.params.length} value${f.params.length === 1 ? "" : "s"}` : "no values"}: this one is not used`);
      f.params.forEach((p, i) => join(p.sym, i < ts.length ? ts[i] : ts.open ? ANY : NIL)); return f.gives === undefined ? [ANY] : f.gives;
    }
    const t = e.k === "method" ? kind(e.of) : kind(e.of);
    if (e.k === "method") {
      if (!(t & (STR | VEC | TAB | OBJ))) say(e.of, `${name_(e.of)} is ${said(t)}: it has no "${e.name}"`);
      else if (t === VEC) { const x = has(VECTOR, e.name) ? VECTOR[e.name] : null; if (!x) { say(e.at, `A vec has no "${e.name}"${hint(e.name, Object.keys(VECTOR))}`); return null; } arguments_(e, { x, key: `:${e.name}` }); return [KIND[x.r]]; }
      else if (t === STR) { const x = has(LIBS.string, e.name) ? LIBS.string[e.name] : null; if (!x) { say(e.at, `A text has no "${e.name}"${hint(e.name, Object.keys(LIBS.string))}`); return null; } arguments_(e, { x, key: `:${e.name}` }, 1); return x.r === "..." ? null : (x.r || "").split(",").filter(Boolean).map((r) => KIND[r.replace("?", "")] | (r.endsWith("?") ? NIL : 0)); }
      return null;
    }
    if (!(t & (FUNC | TAB | OBJ))) say(e.of, e.of.k === "name" && e.of.name && t === NIL && !(e.of.sym?.type & ~NIL) ? `"${e.of.name}" never gets a function` : `${name_(e.of)} is ${said(t)}: only a function can be called`);
    return null;
  };
  const name_ = (e) => (e.k === "name" ? `"${e.name}"` : e.k === "field" ? `"${e.name}"` : "This");
  /** Kinds of a list of values, where the last can give several. open: there may be more. */
  const values = (list) => { const out = []; out.open = false; list.forEach((e, i) => { const last = i === list.length - 1; if (last && !e.wrapped && (e.k === "call" || e.k === "method" || e.k === "dots")) { const r = results(e); e.kinds = r; if (r) out.push(...r); else out.open = true; } else out.push(kind(e)); }); return out; };
  const arguments_ = (e, d, skip = 0) => {
    const ts = values(e.args); if (d.forms?.length > 1) { const f = d.forms.find((f) => takes(f.x.a).every((s, i) => { const t = i < ts.length ? ts[i] : ts.open ? ANY : NIL; return !t || t & (KIND[s.type] ?? ANY) || (s.def !== undefined && t & NIL); })) || d.forms[0]; d.key = f.key; d.x = f.x; }
    if (d.key.startsWith("kamek.") || d.key.startsWith("cpp.")) kamek_(e, d.key);
    const title = d.key.startsWith("MR.") ? d.key.replace(/#\d+$/, "") : d.key.replace("self.", "self:"), spec = takes(d.x.a).slice(skip), rest = spec.at(-1)?.rest ? spec.pop() : null;
    if (!rest && ts.length > spec.length && !ts.open) say(e.args[spec.length] || e, spec.length ? `${title} takes ${spec.length === 1 ? "one value" : `${spec.length} values`}: ${spec.map((s) => s.name).join(", ")}` : `${title} takes no values`);
    spec.forEach((s, i) => {
      const a = e.args[i], t = i < ts.length ? ts[i] : ts.open ? ANY : NIL;
      if (s.words && a?.k === "string" && !s.words.includes(a.v)) { say(a, `"${a.v}" is not one of these: ${s.words.map((x) => `"${x}"`).join(", ")}`); return; }
      if (t === NIL && !a) { if (s.def === undefined && s.type !== "any") say(e, `${title} needs ${spec.filter((x) => x.def === undefined).map((x) => x.name).join(", ")}`); return; }
      const want = s.type === "func" ? FUNC | TAB : s.type === "bool" ? ANY : s.type === "str" ? STR | NUM : KIND[s.type] ?? ANY; if (t & want || (s.def !== undefined && t & NIL)) { if (a?.k === "string" && s.type === "str" && (d.x.cpp || d.x.game) && !d.x.free && /[^\x20-\x7e\n\t]/.test(a.v)) say(a, "The game's names have plain letters only, without accents"); return; }
      if (a?.k === "name" && a.name === "player" && want & VEC) { say(a, `Write player.position here: "player" is everything about Mario, and ${title} needs a place`); return; }
      say(a || e, s.words ? `Write one of these: ${s.words.map((x) => `"${x}"`).join(", ")}` : `${title} needs ${said(want)} for "${s.name}", and this is ${said(t)}`);
    });
  };
  // ---- Kamek and the C++ of the game: the names are looked up while the module is built, so they are written in the call itself.
  const kamek = { symbols: new Set(), patches: [], objects: new Set(), codes: new Set(), touches: [] };
  const named = (w, key) => { // the place a call is about: { name, offset }, or null
    if (w?.k === "string") { const p = placeOf(w.v); if (!p) wrong(w, `"${w.v}" is not a name of the game: write it as in Syati's list, such as "kill__9LiveActorFv" or "kill__9LiveActorFv+0x18"`); else kamek.symbols.add(p.name); return p; }
    if (w?.k === "number") { if (w.v < 0x80000000) wrong(w, "An address of the game begins at 0x80000000"); else warn(w, "An address is right for one region of the game only: a name works in all of them"); return { name: null, offset: w.v }; }
    if (w && kind(w) & STR && !(kind(w) & (OBJ | NUM))) warn(w, `The names of the game are looked up while the module is built: only those written between quotes in ${key} are there`); return null;
  };
  const signed = (a) => { if (a?.k !== "string") { if (a && !(kind(a) & STR)) wrong(a, 'Write what it takes and gives back between quotes, such as "object, s32 -> bool"'); return null; } const g = signatureOf(a.v); if (g.error) { wrong(a, g.error); return null; } return g; };
  const kamek_ = (e, key) => {
    if (!loud) return; const [w, second, third] = e.args, [lib, how] = key.split("."), number = (a) => (a?.k === "number" ? a.v : a?.k === "unary" && a.op === "-" && a.v.k === "number" ? -a.v.v : undefined);
    if (lib === "cpp") {
      if (how === "class") {
        if (w?.k === "string") { const [own, of, more] = w.v.split(/(?<!:):(?!:)/).map((s) => s.trim()), bad = [own, ...(of === undefined ? [] : [of])].find((s) => !/^[A-Za-z_][\w:]*(?:<.*>)?$/.test(s)); if (bad !== undefined || more !== undefined) wrong(w, 'Write the name of the class, and after ":" the one it comes from: "Lift : LiveActor"'); }
        if (third?.k === "table") for (const it of third.items) { if (it.value.k !== "string") { if (!(kind(it.value) & STR)) wrong(it.value, 'Each member is a text, such as "f32 @0x90"'); continue; } const m = it.key === "__vt" ? tableOf(it.value.v) : memberOf(it.value.v); if (m.error) wrong(it.value, m.error); else if (m.symbol) kamek.symbols.add(m.symbol); }
      } else if (how === "fn") { named(w, key); signed(second); } else if (how === "callback") signed(second);
      else if (["new", "temp", "static", "cast", "sizeof"].includes(how) && w?.k === "string") { const bad = typeError(w.v); if (bad) wrong(w, bad); }
      else if (how === "object") { if (w?.k !== "string") { if (w) wrong(w, "The name of the object is written here, between quotes: the game looks for it before the scripts run"); } else if (!/^[A-Za-z]\w{1,59}$/.test(w.v)) wrong(w, "The name of an object has letters, numbers and _ only"); else kamek.objects.add(w.v); }
      return;
    }
    if (how === "original" || how === "registers") return;
    if (how === "code") { // the instructions are made here: at the start of the game there is only what they became
      if (w?.k !== "string") { if (w) wrong(w, "The code is written here, between quotes or [[ ]]: it becomes instructions while the module is built"); return; } const r = assemble(w.v); for (const x of r.errors) { const l = w.line + x.line + (w.next ? 1 : 0); wrong(l === w.line ? w : { line: l, col: 1, end: 200 }, x.message); } for (const n of r.names) kamek.symbols.add(n); kamek.codes.add(w.v); return;
    }
    const place = named(w, key), hook = ["call", "branch", "pointer"].includes(how); if (e.top && place && (hook ? e.args.length > 1 : how === "nop" || /^write/.test(how))) kamek.touches.push({ how, place, value: hook ? null : number(second) ?? null, line: e.line ?? w.line });
    if (hook && e.args[3]) named(e.args[3], key); if (hook && second && second.k !== "string" && kind(second) & (NUM | OBJ)) { if (third) wrong(third, "The game goes to that address by itself: here there is no function"); return; }
    if (hook || how === "run") {
      const g = signed(second); if (!g) return; const all = place?.name && !place.offset ? argumentsIn(place.name) : null;
      if (all && (how === "run" || how === "branch") && (all.length !== g.args.length || all.some((k, i) => (k === "float") !== ["f32", "float"].includes(g.args[i])))) warn(second, `From its name, this function takes ${all.length ? `"${all.join(", ")}"` : "nothing"}`);
      if (how === "run" && e.args.length - 2 !== g.args.length && !["call", "method", "dots"].includes(e.args.at(-1)?.k)) wrong(e.args[2] || e, `It takes ${g.args.length} value${g.args.length === 1 ? "" : "s"} after "${second.v}", and ${e.args.length - 2} ${e.args.length === 3 ? "is" : "are"} here`);
    }
    if (e.top && place && (how === "nop" || (/^write/.test(how) && number(second) !== undefined && (!third || number(third) !== undefined)))) { e.patch = true; kamek.patches.push({ how, place, value: number(second), original: number(third), script: name, line: e.line ?? w.line }); }
  };
  const math = (op, a, b, e) => {
    const x = kind(a), y = kind(b), free = (x | y) & (TAB | OBJ); let out = 0;
    if (x & (NUM | STR) && y & (NUM | STR)) out |= NUM;
    if (op === "+" || op === "-") { if (x & VEC && y & VEC) out |= VEC; } else if (op === "*") { if ((x & VEC && y & NUM) || (x & NUM && y & VEC)) out |= VEC; } else if (op === "/") if (x & VEC && y & NUM) out |= VEC;
    if (x === ANY || y === ANY || free) out = x === NUM && y === NUM ? NUM : out || ANY; if (free) return ANY; if (out) return out;
    if (x & VEC && y & VEC) say(e, op === "*" ? "Two vecs cannot be multiplied: use a:dot(b) or a:cross(b)" : op === "/" ? "A vec can only be divided by a number" : `"${op}" works on numbers, and this is a vec`);
    else if ((x & VEC && y & NUM) || (x & NUM && y & VEC)) say(e, op === "+" || op === "-" ? `A number and a vec cannot be ${op === "+" ? "added" : "subtracted"}: use vec(0, 10, 0) or change one part, as in place.y` : op === "/" ? "A number cannot be divided by a vec" : `"${op}" works on numbers, and this is a vec`);
    else { const bad = x & (NUM | VEC | STR) ? [y, b] : [x, a]; say(bad[1], `"${op}" works on numbers${"+-*/".includes(op) ? " and vecs" : ""}, and ${bad[1].k === "name" ? `"${bad[1].name}"` : "this"} is ${said(bad[0])}`); }
    return ANY;
  };
  const kind = (e) => (e.kind = kindOf(e));
  const kindOf = (e) => {
    switch (e.k) {
      case "nil": return NIL; case "bool": return BOOL; case "number": return NUM; case "string": return STR; case "func": body(e); return FUNC; case "dots": return ANY;
      case "name": if (e.isSelf) return OBJ; if (e.lib) return TAB; if (e.direct) return FUNC; if (!e.sym) return ANY; return e.sym.type || (changed && !loud ? 0 : NIL);
      case "table": e.items.forEach((it) => { if (it.index && kind(it.index) === NIL) say(it.index, "This is nil, and nothing can be kept under nil"); kind(it.value); }); return TAB;
      case "call": case "method": { const r = results(e); return r ? first(r) : ANY; }
      case "field": {
        if (e.direct) return KIND[e.direct.x.t] ?? ANY; if (e.member) { return FUNC; }
        if (e.of.lib === "args") { const a = argList.find((x) => x.name === e.name); if (!a) { say(e.at, `"${e.name}" is not in the args of the object${hint(e.name, argList.map((x) => x.name)) || (described ? "" : ". Write object { args = { speed = 10 } } at the top")}`); return ANY; } return typeof a.value === "number" ? NUM : BOOL; }
        const t = kind(e.of); if (!t) return 0;
        if (t === VEC) { if (["x", "y", "z"].includes(e.name)) return NUM; say(e.at, has(VECTOR, e.name) ? `To call it write ":${e.name}()"` : `A vec has x, y and z, not "${e.name}"`); return ANY; }
        if (!(t & (TAB | OBJ | VEC | STR))) { say(e.of, `${name_(e.of)} is ${said(t)}: it has no "${e.name}"`); return ANY; }
        if (t === OBJ && has(LIBS.self, e.name)) return LIBS.self[e.name].t ? KIND[LIBS.self[e.name].t] ?? ANY : FUNC; return ANY;
      }
      case "index": { const t = kind(e.of), i = kind(e.i); if (t && !(t & (TAB | OBJ | VEC | STR))) say(e.of, `Only a table has "[ ]", and ${name_(e.of).replace("This", "this")} is ${said(t)}`); else if (i === NIL) say(e.i, "This is nil: nothing is kept under nil"); return ANY; }
      case "unary": {
        const t = kind(e.v); if (e.op === "not") return BOOL; if (!t) return 0;
        if (e.op === "#") { if (!(t & (TAB | STR))) say(e.v, `"#" counts a table or a text, and this is ${said(t)}`); return NUM; }
        if (e.op === "-") { if (!(t & (NUM | VEC | TAB | STR))) say(e, `"-" needs a number or a vec, and this is ${said(t)}`); return t & TAB || t === ANY ? ANY : (t & NUM || t & STR ? NUM : 0) | (t & VEC) || ANY; } if (!(t & (NUM | TAB | STR))) say(e, `"~" needs a number, and this is ${said(t)}`); return NUM;
      }
      case "binary": {
        const { op, a, b } = e;
        if (op === "and") { const x = condition(a), y = kind(b); return (x & (NIL | BOOL)) | y; }
        if (op === "or") { const x = a.k === "binary" && a.op === "and" ? kind(a) : condition(a, true), y = kind(b); return (x & ~NIL) | y; }
        if (op === "..") { for (const x of [a, b]) { const t = kind(x); if (t && !(t & (NUM | STR | TAB | BOOL | VEC | OBJ))) say(x, `".." joins texts and numbers, and ${name_(x).replace("This", "this")} is ${said(t)}`); } return (a.kind | b.kind) & TAB && (a.kind | b.kind) !== ANY ? ANY : STR; }
        if (op === "==" || op === "~=") { const x = kind(a), y = kind(b); if (x && y && !(x & y)) tell(e, x === NIL || y === NIL ? `This is never nil: it is ${said(x === NIL ? y : x)}` : `${said(x)} and ${said(y)} can never be the same`.replace(/^./, (c) => c.toUpperCase())); return BOOL; }
        if (["<", ">", "<=", ">="].includes(op)) { const x = kind(a), y = kind(b), ok = (x & NUM && y & NUM) || (x & STR && y & STR) || (x | y) & TAB; if (x && y && !ok) { const bad = x & (NUM | STR) ? [y, b] : [x, a]; say(bad[1], `"${op}" compares numbers, and ${name_(bad[1]).replace("This", "this")} is ${said(bad[0])}`); } return BOOL; }
        const x = kind(a), y = kind(b); if (!x || !y) return 0; return math(op, a, b, e);
      }
    }
    return ANY;
  };
  const condition = (e, quiet) => { const t = kind(e); if (!quiet && t === NUM && e.k !== "number") tell(e, 'In Lua a number always counts as "yes". Compare it, as in x > 0'); else if (!quiet && t === FUNC && e.member) tell(e, `This is always "yes": to call it write "${e.name}()"`); return t; };
  const body = (f) => {
    if (f.busy) return; f.busy = true;
    if (f.event) { const g = takes(EVENT_GIVES[f.event]); f.params.forEach((p, i) => { join(p.sym, g[i] ? KIND[g[i].type] ?? ANY : NIL); if (!g[i]) say(p, `"${f.event}" receives ${g.length ? `${g.length} value${g.length === 1 ? "" : "s"}: ${g.map((x) => x.name).join(", ")}` : "nothing"}`); }); }
    f.params.forEach((p) => { if (p.hidden && !p.sym.type) join(p.sym, ANY); });
    const was = inFunc; inFunc = f; f.body.forEach(run); inFunc = was; const end = f.body.at(-1);
    if (f.gives === undefined && !f.returns) { f.gives = []; changed = true; } if (f.gives && f.returns && end?.k !== "return" && !always(end)) f.gives.forEach((t, i) => { if (!(t & NIL)) { f.gives[i] |= NIL; changed = true; } }); f.busy = false;
  };
  const always = (s) => (s?.k === "if" ? !!s.other && s.parts.every((p) => p.body.at(-1)?.k === "return" || always(p.body.at(-1))) && (s.other.at(-1)?.k === "return" || always(s.other.at(-1))) : s?.k === "return" || (s?.k === "while" && literal(s.test) === true));
  let inFunc = null;
  const endless = (s, test) => {
    if (!loud || test !== true) { if (loud && test === undefined && s.body.every((x) => takesTime(x) === 0)) { let asks = false; const look = (n) => { if (n.direct && !n.direct.key.startsWith("math.")) asks = true; children(n, look); }; look(s.test); let does = false; const work = (n) => { if (n.k === "assign" || n.k === "local" || n.k === "break" || n.k === "return" || n.k === "call" || n.k === "method") does = true; children(n, work); }; s.body.forEach(work); if (asks && !does) tell(s, "The game stands still while this repeats, so what it checks may never change. Put wait() inside"); } return; }
    if (s.body.some((x) => takesTime(x) > 0)) return; let out = false; const look = (n, deep) => { if (n.k === "func") return; if (n.k === "return" || n.k === "goto" || (n.k === "break" && !deep) || (n.k === "do-call" && n.call.direct?.key === "error")) out = true; children(n, (y) => look(y, deep || ["while", "repeat", "for", "each"].includes(n.k))); }; s.body.forEach((x) => look(x, false)); if (out) return;
    wrong(s, inFunc?.event === "onUpdate" ? "This never ends, so the game would freeze. onUpdate already repeats by itself" : "This never ends, so the game would freeze. Put wait() inside");
  };
  const run = (s) => {
    switch (s.k) {
      case "local": { const ts = values(s.values); if (loud && s.values.length > s.names.length) warn(s.values[s.names.length], "There are more values than names"); if (loud && s.values.length === 1 && s.values[0].kinds?.length === 0 && s.values[0].k !== "dots") warn(s.values[0], "This gives nothing back"); s.names.forEach((n, i) => join(n.sym, i < ts.length ? ts[i] : ts.open ? ANY : NIL)); return; }
      case "localfunc": join(s.sym, FUNC); body(s.func); return;
      case "function": if (s.target.k === "name") join(s.target.sym, FUNC); else { target(s.target); } body(s.func); return;
      case "assign": { const ts = values(s.values); if (loud && s.values.length > s.targets.length) warn(s.values[s.targets.length], "There are more values than names"); s.targets.forEach((x, i) => { const t = i < ts.length ? ts[i] : ts.open ? ANY : NIL; if (x.k === "name") { join(x.sym, t); return; } target(x, t, s.values[Math.min(i, s.values.length - 1)]); }); return; }
      case "do-call": if (!s.skip) results(s.call); return;
      case "do": s.body.forEach(run); return;
      case "if": s.parts.forEach((p) => { condition(p.test); p.body.forEach(run); }); s.other?.forEach(run); return;
      case "while": condition(s.test); s.body.forEach(run); endless(s, literal(s.test)); return;
      case "repeat": s.body.forEach(run); condition(s.test); endless(s, literal(s.test) === false ? true : undefined); return;
      case "for": for (const e of [s.from, s.to, s.step]) if (e) { const t = kind(e); if (t && !(t & (NUM | STR))) say(e, `"for" counts with numbers, and this is ${said(t)}`); } if (s.step && literal(s.step) === 0) say(s.step, "A step of 0 never ends"); join(s.v.sym, NUM); s.body.forEach(run); return;
      case "each": {
        const ts = values(s.list), c = s.list[0], key = c.direct?.key; if (s.list.length === 1 && ts[0] && !(ts[0] & (FUNC | TAB)) && !ts.open) say(c, `A list is walked with ipairs or pairs: for i, value in ipairs(…) do`); else if (s.list.length === 1 && c.k !== "call" && c.k !== "method" && ts[0] === TAB) say(c, "Write ipairs(…) or pairs(…) around the table: for i, value in ipairs(list) do");
        s.names.forEach((n, i) => join(n.sym, key === "ipairs" && !i ? NUM : (key === "ipairs" || key === "pairs") && i > 1 ? NIL : ANY)); s.body.forEach(run); return;
      }
      case "return": { const ts = values(s.values), f = inFunc; if (!f) return; if (f.event && s.values.length && loud && !["onMessage"].includes(f.event)) tell(s, `The game does not use what "${f.event}" gives back`); if (ts.open || f.gives === null) { if (f.gives !== null) { f.gives = null; changed = true; } return; } if (f.gives === undefined) { f.gives = [...ts]; changed = true; return; } for (let i = 0; i < Math.max(ts.length, f.gives.length); i++) { const t = (i < f.gives.length ? f.gives[i] : NIL) | (i < ts.length ? ts[i] : NIL); if (t !== f.gives[i]) { f.gives[i] = t; changed = true; } } }
    }
  };
  const target = (x, t = ANY, value = null) => {
    if (x.direct) { const k = KIND[x.direct.x.t] ?? ANY, want = k === BOOL ? ANY : k; if (t && !(t & want)) say(value || x, `"${x.of.name}.${x.name}" is ${said(k)}, and ${said(t)} is given to it`); return; }
    const o = kind(x.of); if (x.k === "index") kind(x.i); if (!o) return;
    if (o === VEC) { if (x.k === "field" && !["x", "y", "z"].includes(x.name)) say(x.at, `A vec has x, y and z, not "${x.name}"`); else if (x.k === "field" && t && !(t & NUM)) say(value || x, `"${x.name}" of a vec is a number, and ${said(t)} is given to it`); else if (x.k === "field" && x.of.k === "name" && x.of.sym?.attr) say(x, `"${x.of.name}" is <const>: it cannot be changed`); else if (x.k === "field" && !["name", "field", "index"].includes(x.of.k)) say(x, "This changes a vec that nothing keeps"); return; }
    if (!(o & (TAB | OBJ))) say(x.of, `${name_(x.of)} is ${said(o)}: nothing can be kept in it`);
  };
  // A function never called by name, or handed around, can receive anything.
  const direct = new Map(); for (const s of globals.values()) if (s.func) direct.set(s.func, s); const syms = (body) => body.forEach((s) => { if (s.k === "localfunc") direct.set(s.func, s.sym); if (s.k === "local" && s.names.length === 1 && s.names[0].sym.func) direct.set(s.names[0].sym.func, s.names[0].sym); for (const b of [s.body, s.other, ...(s.parts || []).map((p) => p.body)]) if (b) syms(b); }); syms(tree.body); for (const f of funcs) syms(f.body);
  for (const f of funcs) { const s = direct.get(f); if (!f.event && (!s || s.loose || !known(s) || !s.reads)) f.params.forEach((p) => { p.sym.type = ANY; }); }
  for (let n = 0; n < 20 && changed; n++) { changed = false; tree.body.forEach(run); } loud = true; changed = false; tree.body.forEach(run);

  // ---- What is left to say
  for (const s of tree.body) if (s.k !== "localfunc" && s.k !== "function" && !(s.k === "local" && s.values.every((v) => v.k === "func")) && !s.skip && takesTime(s) === WAITS) { let at = s; const look = (x) => { if (x.direct?.x.wait) at = x; children(x, look); }; look(s); wrong(at, "Nothing can wait up here: put it in onStart"); }
  for (const f of funcs) if (f.event && isModule) wrong(f, `This script is used by others: the game never calls its "${f.event}"`);
  const meant = (name) => (/^on/i.test(name) ? near(name, Object.keys(EVENTS)) : null);
  for (const g of globals.values()) if (g.func && !has(EVENTS, g.name) && !g.reads) { const n = meant(g.name); if (n) warn(g.at || g.func, `"${g.name}" is not something that happens in the game. Did you mean "${n}"?`); }
  { const seen = (body) => body.forEach((s) => { if (s.k === "localfunc" && !s.sym.reads) warn(s.at, `Nothing calls "${s.name}"`); }); seen(tree.body); for (const g of globals.values()) if (g.func && g.writes === 1 && !g.inside && !g.reads && !has(EVENTS, g.name) && !isModule && !meant(g.name)) warn(g.at || g.func, `Nothing calls "${g.name}"`); }
  if (modules) { const look = (x) => { if (x.direct?.key === "require" && x.args[0]?.k === "string") { if (!modules.includes(x.args[0].v)) wrong(x.args[0], `There is no script "${x.args[0].v}" that gives something back with "return"${hint(x.args[0].v, modules)}`); } children(x, look); }; tree.body.forEach(look); }
  const events = {}; for (const n of Object.keys(EVENTS)) if (globals.has(n)) events[n] = globals.get(n).slot;
  if (!isModule && !Object.keys(events).length && !errors.length && tree.body.every((s) => s.skip || ["local", "localfunc", "function"].includes(s.k))) warn({ line: 1, col: 1 }, "Nothing happens yet: write a function such as onUpdate");
  if (uses.has("model") && !options.model && !isModule) warn({ line: 1 }, 'The script uses the model, but there is none: write object { model = "…" } at the top');
  if (options.solid && !options.model) wrong({ line: 1 }, "Only an object with a model can be solid");
  if (!goodName(name)) wrong({ line: 1 }, "The name of the script must start with a letter and have letters, numbers and _ only");
  const requires = []; { const look = (x) => { if (x.direct?.key === "require" && x.args[0]?.k === "string") requires.push(x.args[0].v); children(x, look); }; tree.body.forEach(look); }
  return { name, errors, warnings, slots, events, uses: [...uses], requires, kamek: { symbols: [...kamek.symbols], patches: kamek.patches, objects: [...kamek.objects], codes: [...kamek.codes], touches: kamek.touches }, globals: [...globals.values()].map((g) => [g.name, g.slot]), info: { options, args: argList, events: Object.keys(events), module: isModule, mod: isMod } };
}

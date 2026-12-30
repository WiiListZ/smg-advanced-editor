// Checked syntax tree → bytecode: small instructions for the script machine, the same one in the game
// (cpp/LuaVm.cpp) and in the editor's try-out (vm.js). An instruction is 32 bits: 8 for what to do, 24
// for its number. Values are worked on in a stack; where everything is in it is known here already.
export const OPS = ["NIL", "TRUE", "FALSE", "K", "INT", "POP", "TOP", "LGET", "LSET", "CNEW", "CGET", "CSET", "UGET", "UCGET", "UCSET", "EGET", "ESET", "SELF", "LIB", "CLOS", "TABLE", "GETF", "GETI", "SETF", "SETI", "KEEPF", "KEEPI", "KEEPA", "KEEPL", "PUTC",
  "ADD", "SUB", "MUL", "DIV", "MOD", "IDIV", "POW", "BAND", "BOR", "BXOR", "SHL", "SHR", "UNM", "BNOT", "NOT", "LEN", "CAT", "EQ", "NE", "LT", "LE", "GT", "GE", "JMP", "JF", "JT", "JFK", "JTK", "CALL", "NCALL", "SELFM", "TAIL", "RET", "DOTS", "FPREP", "FLOOP", "GCALL", "GTEST", "CLOSE"];
export const OP = Object.fromEntries(OPS.map((n, i) => [n, i]));
/** Instructions followed by a second number. */
export const WIDE = new Set([OP.NCALL, OP.FPREP, OP.FLOOP, OP.GTEST, OP.KEEPL, OP.PUTC]);
const BINARY = { "+": "ADD", "-": "SUB", "*": "MUL", "/": "DIV", "%": "MOD", "//": "IDIV", "^": "POW", "&": "BAND", "|": "BOR", "~": "BXOR", "<<": "SHL", ">>": "SHR", "==": "EQ", "~=": "NE", "<": "LT", "<=": "LE", ">": "GT", ">=": "GE" };
/** vec(1, 2, 3) is known already. */
const still = (e) => e.k === "call" && e.direct?.key === "vec" && e.args.length === 3 && e.args.every((a) => a.k === "number");
const ALL = -1, many = (e) => !e.wrapped && !still(e) && (e.k === "call" || e.k === "method" || e.k === "dots");

/** checked: what check() gives back → { consts, protos: [{ name, code, lines, params, dots, max, ups }], slots, natives: [key] } */
export function writeCode(tree, checked) {
  const consts = [], constAt = new Map(), natives = [], nativeAt = new Map(), protos = [];
  const konst = (v) => { const key = typeof v === "object" ? `v${v.join()}` : typeof v + (Object.is(v, -0) ? "-0" : v); if (!constAt.has(key)) { constAt.set(key, consts.length); consts.push(v); } return constAt.get(key); };
  const native = (key) => { if (!nativeAt.has(key)) { nativeAt.set(key, natives.length); natives.push(key); } return nativeAt.get(key); };

  function func(node, up, main = false) {
    const proto = { name: main ? "main" : node.title || "function", code: [], lines: [], names: {}, params: main ? 0 : node.params.length, dots: main || node.dots, max: 0, ups: [], line: node.line || 1, last: node.last || 0 }, index = protos.push(proto) - 1, ups = new Map();
    let depth = proto.params, line = proto.line, block = null; proto.max = depth;
    const { code, lines } = proto, grow = (n) => { depth += n; if (depth > proto.max) proto.max = depth; };
    const put = (word) => { code.push(word >>> 0); lines.push(line); return code.length - 1; };
    const op = (name, a = 0, change = 0, second) => { const i = put(OP[name] | (a & 0xffffff) << 8); if (second !== undefined) put(second); grow(change); return i; };
    const here = () => code.length;
    /** What the instruction just written works on, for the messages of the try-out. */
    const said = (e) => e?.k === "name" || e?.k === "field" || e?.k === "method" ? e.name : "", about = (...list) => { const l = list.map(said); if (l.some(Boolean)) proto.names[code.length - 1] = l.length > 1 ? l : l[0]; };
    // Jumps count from the instruction after them. In a wide instruction the way is its second number.
    const jump = (name, change = 0) => op(name, 0, change), land = (i, to = here()) => { const o = code[i] & 255; if (WIDE.has(o)) code[i + 1] = (to - i - 2) >>> 0; else code[i] = (o | ((to - i - 1) & 0xffffff) << 8) >>> 0; };
    const drop = (to) => { if (depth > to) op("POP", depth - to, to - depth); };

    // ---- Names
    const capture = (sym) => { // the number of a value taken from the function around
      if (ups.has(sym)) return ups.get(sym);
      const n = proto.ups.length; ups.set(sym, n); proto.ups.push(null);
      proto.ups[n] = sym.self === node ? { from: "self" } : sym.fn === up.node ? { from: "slot", at: sym.slot } : { from: "up", at: up.capture(sym) }; return n;
    };
    const get = (sym) => { if (sym.kind === "env") op("EGET", sym.slot, 1); else if (sym.fn === node) op(sym.cell ? "CGET" : "LGET", sym.slot, 1); else { const n = capture(sym); op(sym.cell ? "UCGET" : "UGET", n, 1); } };
    const set = (sym) => { if (sym.kind === "env") op("ESET", sym.slot, -1); else if (sym.fn === node) op(sym.cell ? "CSET" : "LSET", sym.slot, -1); else op("UCSET", capture(sym), -1); };
    /** The value just put on the stack becomes a local. */
    const own = (sym, slot = depth - 1) => { sym.slot = slot; sym.fn = node; if (sym.cell) op("CNEW", slot); };

    // ---- Expressions: leave as many values as wanted, or all of them (ALL)
    const fit = (want) => { if (want === 0) op("POP", 1, -1); else if (want > 1) op("NIL", want - 1, want - 1); };
    const ex = (e, want = 1) => {
      const was = line; if (e.line) line = e.line;
      if (many(e)) { if (e.k === "dots") op("DOTS", want + 1, Math.max(0, want)); else call(e, want); } else { value(e); if (want !== ALL) fit(want); }
      line = was;
    };
    /** Exactly n values from a list, or all of them. */
    const list = (values, n) => {
      values.forEach((e, i) => { const last = i === values.length - 1; ex(e, n === ALL ? last && many(e) ? ALL : 1 : i >= n ? 0 : last ? n - i : 1); });
      if (n !== ALL && !values.length && n) op("NIL", n, n);
    };
    const call = (e, want, tail = false) => {
      const slot = depth, d = e.direct;
      if (d) { if (d.self) op("SELF", 0, 1); list(e.args, ALL); line = e.line; op("NCALL", slot | (want + 1) << 12, 0, native(d.key)); }
      else { ex(e.of); if (e.k === "method") { op("SELFM", konst(e.name), 1); about(e.of); } list(e.args, ALL); line = e.line; op(tail ? "TAIL" : "CALL", slot | (want + 1) << 12); about(e.k === "method" ? e : e.of); }
      depth = slot; grow(Math.max(0, want));
    };
    const value = (e) => {
      switch (e.k) {
        case "nil": op("NIL", 1, 1); return;
        case "bool": op(e.v ? "TRUE" : "FALSE", 0, 1); return;
        case "number": if (Number.isInteger(e.v) && Math.abs(e.v) < 0x7fffff && !Object.is(e.v, -0)) op("INT", e.v, 1); else op("K", konst(e.v), 1); return;
        case "string": op("K", konst(e.v), 1); return;
        case "func": op("CLOS", func(e, me), 1); return;
        case "dots": op("DOTS", 2, 1); return;
        case "call": case "method":
          if (still(e)) { op("K", konst(e.args.map((a) => Math.fround(a.v))), 1); return; }
          call(e, 1); return;
        case "name": if (e.sym) get(e.sym); else if (e.isSelf) op("SELF", 0, 1); else if (e.lib) op("LIB", konst(e.lib), 1); else if (e.direct) { op("LIB", konst(""), 1); op("GETF", konst(e.name)); } else op("NIL", 1, 1); return;
        case "field": if (e.direct) { const slot = depth; if (e.direct.self) op("SELF", 0, 1); op("NCALL", slot | 2 << 12, 0, native(e.direct.key)); depth = slot; grow(1); return; } ex(e.of); op("GETF", konst(e.name)); about(e.of); return;
        case "index": ex(e.of); ex(e.i); op("GETI", 0, -1); about(e.of); return;
        case "unary": ex(e.v); op({ "-": "UNM", not: "NOT", "#": "LEN", "~": "BNOT" }[e.op]); return;
        case "binary": {
          if (e.op === "and" || e.op === "or") { ex(e.a); const j = jump(e.op === "and" ? "JFK" : "JTK", -1); ex(e.b); land(j); return; }
          if (e.op === "..") { const slot = depth; let x = e; ex(x.a); while (x.b.k === "binary" && x.b.op === ".." && !x.b.wrapped) { x = x.b; ex(x.a); } ex(x.b); line = e.line; op("CAT", slot); depth = slot; grow(1); return; }
          ex(e.a); ex(e.b); line = e.at?.line || e.line; op(BINARY[e.op], 0, -1); about(e.a, e.b); return;
        }
        case "table": {
          const slot = depth; let n = 0; op("TABLE", e.items.filter((i) => !i.key && !i.index).length, 1);
          e.items.forEach((it, i) => {
            if (it.key) { ex(it.value); op("KEEPF", konst(it.key), -1); } else if (it.index) { ex(it.index); ex(it.value); op("KEEPI", 0, -2); }
            else if (i === e.items.length - 1 && many(it.value)) { ex(it.value, ALL); op("KEEPL", slot, 0, n + 1); depth = slot + 1; } else { ex(it.value); op("KEEPA", ++n, -1); }
          });
        }
      }
    };

    // ---- Giving values. A vec is a value of its own: changing one part of it writes the whole back.
    const isPart = (x) => x.k === "field" && !x.direct && ["x", "y", "z"].includes(x.name) && ["name", "field", "index"].includes(x.of.k) && !x.of.isSelf && !x.of.lib && !x.of.wrapped;
    const store = (x, give) => { // give: puts the value on the stack
      if (x.k === "name") { give(); set(x.sym); return; }
      if (isPart(x)) {
        const o = x.of, slot = depth; let back;
        if (o.k === "name") { ex(o); back = () => { if (o.sym && (o.sym.attr !== "const" || o.sym.kind === "env")) set(o.sym); else op("POP", 1, -1); }; }
        else if (o.direct) { ex(o); back = () => { if (o.direct.put) put_(o.direct); else op("POP", 1, -1); }; }
        else if (o.k === "field") { ex(o.of); op("LGET", slot, 1); op("GETF", konst(o.name)); back = () => op("SETF", konst(o.name), -2); }
        else { ex(o.of); ex(o.i); op("LGET", slot, 1); op("LGET", slot + 1, 1); op("GETI", 0, -1); back = () => op("SETI", 0, -3); }
        const extra = depth - slot - 1; give(); line = x.line; const j = op("PUTC", konst(x.name), -1, 0); if (said(o)) proto.names[j] = said(o); back(); // a vec: write it back
        if (extra) { const over = jump("JMP"); land(j); depth = slot + extra; op("POP", extra, -extra); land(over); } else land(j); depth = slot; return;
      }
      if (x.direct) { give(); line = x.line; put_(x.direct); return; }
      ex(x.of); if (x.k === "field") { give(); line = x.line; op("SETF", konst(x.name), -2); } else { ex(x.i); give(); line = x.line; op("SETI", 0, -3); } about(x.of);
    };
    const put_ = (d) => { // the value on top goes to something of the game
      const slot = depth - 1; if (!d.self) { op("NCALL", slot | 1 << 12, 0, native(`${d.key}=`)); depth = slot; return; } // the call has taken it away already
      op("SELF", 0, 1); op("LGET", slot, 1); op("NCALL", (slot + 1) | 1 << 12, 0, native(`${d.key}=`)); depth = slot + 1; drop(slot);
    };
    const assign = (s) => {
      if (s.targets.length === 1 && s.values.length === 1) { store(s.targets[0], () => ex(s.values[0])); return; }
      // Several at once: first what is on the left, then the values, then they are given from the last one.
      const start = depth, left = s.targets.map((x) => { if (x.k === "name" || x.direct || isPart(x)) return null; const at = depth; ex(x.of); if (x.k === "index") ex(x.i); return at; }), first = depth;
      list(s.values, s.targets.length);
      for (let i = s.targets.length - 1; i >= 0; i--) { const x = s.targets[i], give = () => op("LGET", first + i, 1); if (left[i] === null) store(x, give); else { op("LGET", left[i], 1); if (x.k === "index") { op("LGET", left[i] + 1, 1); give(); op("SETI", 0, -3); } else { give(); op("SETF", konst(x.name), -2); } } }
      drop(start);
    };

    // ---- Blocks
    const leave = (to) => { for (let b = block; b && b !== to; b = b.up) for (let i = b.closes.length - 1; i >= 0; i--) op("CLOSE", b.closes[i]); };
    const body = (statements, { loop = null, after = null } = {}) => {
      const start = depth, me = block = { up: block, start, loop, labels: new Map(), gotos: [], closes: [] };
      statements.forEach((s, i) => { line = s.line; run(s, statements.slice(i + 1).every((x) => x.k === "label")); });
      after?.(); for (let i = me.closes.length - 1; i >= 0; i--) op("CLOSE", me.closes[i]); drop(start); block = me.up;
      for (const g of me.gotos) { const l = me.labels.get(g.name); if (l) { code[g.top] = (OP.TOP | l.depth << 8) >>> 0; land(g.jump, l.at); } else block?.gotos.push(g); }
    };
    const go = (name) => { const top = op("TOP", 0), g = { name, top, jump: jump("JMP"), from: block, at: here() }; for (let b = block; b; b = b.up) { const l = b.labels.get(name); if (l) { code[top] = (OP.TOP | l.depth << 8) >>> 0; land(g.jump, l.at); return; } } block.gotos.push(g); };
    const loopBody = (statements, before, breaks) => { const keep = depth; before?.(); body(statements, { loop: { jumps: breaks, depth: keep } }); drop(keep); };
    const run = (s, last) => {
      switch (s.k) {
        case "local": {
          if (s.names[0].sym.kind === "env") { list(s.values, s.names.length); for (let i = s.names.length - 1; i >= 0; i--) set(s.names[i].sym); return; }
          const at = depth; list(s.values, s.names.length); s.names.forEach((n, i) => { own(n.sym, at + i); if (n.attr === "close") block.closes.push(at + i); }); return;
        }
        case "localfunc":
          if (s.sym.kind === "env") { ex(s.func); set(s.sym); return; }
          if (s.sym.cell) { op("NIL", 1, 1); own(s.sym); ex(s.func); set(s.sym); return; }
          s.sym.self = s.func; s.sym.slot = depth; s.sym.fn = node; ex(s.func); return;
        case "function": store(s.target, () => ex(s.func)); return;
        case "assign": assign(s); return;
        case "do-call": if (s.skip || s.call.patch) return; call(s.call, 0); return;
        case "do": body(s.body); return;
        case "if": {
          const ends = []; s.parts.forEach((p, i) => { line = p.test.line; const j = test(p.test, false); body(p.body); if (i < s.parts.length - 1 || s.other) ends.push(jump("JMP")); land(j); }); if (s.other) body(s.other); ends.forEach((j) => land(j)); return;
        }
        case "while": { const start = here(), breaks = [], j = test(s.test, false); loopBody(s.body, null, breaks); line = s.line; land(jump("JMP"), start); land(j); breaks.forEach((b) => land(b)); return; }
        case "repeat": {
          const start = here(), breaks = [], from = depth; body(s.body, { loop: { jumps: breaks, depth: from }, after: () => { line = s.test.line || line; const j = test(s.test, true), n = depth - from; if (n) op("POP", n); land(jump("JMP"), start); land(j); } }); breaks.forEach((b) => land(b)); return;
        }
        case "for": {
          const slot = depth, breaks = []; ex(s.from); ex(s.to); if (s.step) ex(s.step); else op("INT", 1, 1);
          line = s.line; const prep = op("FPREP", slot, 0, 0), start = here(); loopBody(s.body, () => { op("LGET", slot, 1); own(s.v.sym); }, breaks);
          line = s.line; land(op("FLOOP", slot, 0, 0), start); land(prep); breaks.forEach((b) => land(b)); drop(slot); return;
        }
        case "each": {
          const slot = depth, breaks = []; list(s.list, 3); const begin = jump("JMP"), start = here();
          loopBody(s.body, () => { grow(s.names.length); s.names.forEach((n, i) => own(n.sym, slot + 3 + i)); }, breaks);
          land(begin); line = s.line; grow(3 + s.names.length); depth -= 3 + s.names.length; op("GCALL", slot | (s.names.length + 1) << 12); land(op("GTEST", slot, 0, 0), start); breaks.forEach((b) => land(b)); drop(slot); return;
        }
        case "return": {
          const slot = depth, one = s.values[0]; let closes = false; for (let b = block; b; b = b.up) if (b.closes.length) closes = true;
          if (s.values.length === 1 && !closes && !main && (one.k === "call" || one.k === "method") && !one.wrapped && !one.direct) { call(one, ALL, true); op("RET", slot); depth = slot; return; }
          list(s.values, ALL); if (closes) leave(null); op("RET", slot); depth = slot; return;
        }
        case "break": { let b = block; while (!b.loop) b = b.up; leave(b.up); op("TOP", b.loop.depth); b.loop.jumps.push(jump("JMP")); return; }
        case "goto": go(s.name); return;
        case "label": if (last && depth > block.start) { op("TOP", block.start); depth = block.start; } block.labels.set(s.name, { at: here(), depth }); return;
      }
    };
    /** Puts the question on the stack and jumps when it comes out as said. Gives back the jump. */
    const test = (e, when) => { while (e.k === "unary" && e.op === "not") { e = e.v; when = !when; } ex(e); return jump(when ? "JT" : "JF", -1); };

    const me = { node, capture };
    if (!main) node.params.forEach((p, i) => { p.sym.slot = i; p.sym.fn = node; if (p.sym.cell) op("CNEW", i); });
    body(main ? tree.body : node.body); line = proto.last || line; op("RET", depth);
    return index;
  }
  func({ body: tree.body, main: true }, null, true);
  return { name: checked.name, consts, protos, slots: checked.slots, natives, globals: checked.globals, events: checked.events, args: checked.info.args, options: checked.info.options };
}

/** For people: one line for each instruction. */
export function listing(program) {
  return program.protos.map((p, n) => { const out = [`-- ${n} ${p.name}(${p.params}${p.dots ? "…" : ""}) max ${p.max} takes ${JSON.stringify(p.ups)}`]; for (let i = 0; i < p.code.length; i++) { const w = p.code[i], o = w & 255, a = w >> 8, wide = WIDE.has(o); out.push(`${i}\t${p.lines[i]}\t${OPS[o]} ${a}${wide ? ` ${p.code[i + 1] | 0}` : ""}${["K", "GETF", "SETF", "KEEPF", "SELFM", "PUTC", "LIB"].includes(OPS[o]) ? ` (${JSON.stringify(program.consts[a])})` : o === OP.NCALL ? ` (${program.natives[p.code[i + 1]]})` : ""}`); if (wide) i++; } return out.join("\n"); }).join("\n");
}

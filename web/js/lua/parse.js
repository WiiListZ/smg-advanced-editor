// Lua reader: source text → syntax tree, the whole of Lua 5.4. Mistakes get a message that says what to
// write instead. Every node keeps its place (line, col, end).
export class LuaError extends Error {
  constructor(message, at) { super(message); this.line = at?.line || 1; this.col = at?.col || 1; this.end = at?.end || this.col + 1; }
}
const WORDS = new Set(["and", "break", "do", "else", "elseif", "end", "false", "for", "function", "goto", "if", "in", "local", "nil", "not", "or", "repeat", "return", "then", "true", "until", "while"]);
const SIGNS = ["...", "..", "==", "~=", "<=", ">=", "<<", ">>", "//", "::", "+", "-", "*", "/", "%", "^", "#", "&", "|", "~", "<", ">", "=", "(", ")", "{", "}", "[", "]", ";", ":", ",", "."];
const ESCAPES = { n: "\n", t: "\t", r: "\r", a: "\x07", b: "\b", f: "\f", v: "\v", "\\": "\\", '"': '"', "'": "'", "\n": "\n" };
/** Text for the game: one character for each byte, letters with accents written in UTF-8. */
export const bytes = (s) => /[^\x00-\x7f]/.test(s) ? Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join("") : s;
/** What the reader calls a number: 12, 0x1F, 1.5e3, 0x.8p1. NaN when it is not one. */
export function toNumber(text) {
  const t = text.trim(); if (/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t)) return Number(t);
  const m = /^([-+]?)0[xX]([0-9a-fA-F]*)(?:\.([0-9a-fA-F]*))?(?:[pP]([-+]?\d+))?$/.exec(t); if (!m || !(m[2] + (m[3] || ""))) return NaN;
  let v = 0; for (const c of m[2]) v = v * 16 + parseInt(c, 16); let k = 1 / 16; for (const c of m[3] || "") { v += parseInt(c, 16) * k; k /= 16; } return (m[1] === "-" ? -1 : 1) * v * 2 ** Number(m[4] || 0);
}

export function tokens(text) {
  const out = []; let i = 0, line = 1, start = 0;
  const at = (from) => ({ line, col: from - start + 1, end: i - start + 1 });
  const long = (from) => {
    const m = /^\[(=*)\[/.exec(text.slice(i)); if (!m) return null;
    const close = `]${m[1]}]`, e = text.indexOf(close, i + m[0].length); if (e < 0) throw new LuaError("This text or comment never ends", { line, col: from - start + 1 });
    const s = text.slice(i + m[0].length, e).replace(/^\r?\n/, ""), all = text.slice(i, e + close.length); i = e + close.length;
    for (let k = all.indexOf("\n"); k >= 0; k = all.indexOf("\n", k + 1)) { line++; start = i - all.length + k + 1; }
    return s;
  };
  while (i < text.length) {
    const c = text[i], from = i;
    if (c === "\n") { i++; line++; start = i; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === "-" && text[i + 1] === "-") {
      i += 2; if (text[i] === "[" && /^\[=*\[/.test(text.slice(i, i + 20))) { long(from); continue; }
      while (i < text.length && text[i] !== "\n") i++; continue;
    }
    let m;
    if ((m = /^[A-Za-z_]\w*/.exec(text.slice(i, i + 200)))) { i += m[0].length; out.push({ k: WORDS.has(m[0]) ? m[0] : "name", v: m[0], ...at(from) }); continue; }
    if ((m = /^(0[xX][0-9a-fA-F]*(\.[0-9a-fA-F]*)?([pP][+-]?\d+)?|(\d+(\.(?!\.)\d*)?|\.\d+)([eE][+-]?\d+)?)/.exec(text.slice(i, i + 80)))) {
      i += m[0].length; const n = toNumber(m[0]); if (/[A-Za-z_]/.test(text[i] || "") || Number.isNaN(n)) throw new LuaError(`"${m[0]}${/\w/.test(text[i] || "") ? text[i] : ""}" is not a number`, at(from)); out.push({ k: "number", v: n, raw: m[0], ...at(from) }); continue;
    }
    if (c === '"' || c === "'") {
      let s = ""; i++;
      for (;;) {
        const d = text[i]; if (d === undefined || d === "\n") throw new LuaError("This text has no closing quote", { line, col: from - start + 1, end: i - start + 1 });
        if (d === c) { i++; break; }
        if (d !== "\\") { s += d; i++; continue; }
        const e = text[++i], n = /^\d{1,3}/.exec(text.slice(i, i + 3)), hex = /^x([0-9a-fA-F]{2})/.exec(text.slice(i, i + 3)), uni = /^u\{([0-9a-fA-F]{1,6})\}/.exec(text.slice(i, i + 9));
        if (n) { s += `\u0001${String.fromCharCode(+n[0] & 255)}`; i += n[0].length; } else if (hex) { s += `\u0001${String.fromCharCode(parseInt(hex[1], 16))}`; i += 3; } else if (uni && parseInt(uni[1], 16) <= 0x10ffff) { s += String.fromCodePoint(parseInt(uni[1], 16)); i += uni[0].length; }
        else if (e === "z") { i++; while (/\s/.test(text[i] || "")) { if (text[i] === "\n") { line++; start = i + 1; } i++; } } else if (e === "\n") { s += "\n"; i++; line++; start = i; } else if (e in ESCAPES) { s += ESCAPES[e]; i++; } else throw new LuaError(`"\\${e}" is not known inside a text`, { line, col: i - start });
      }
      out.push({ k: "string", v: s.includes("\u0001") ? s.replace(/\u0001([^])|([^\u0001]+)/gu, (_, one, rest) => one !== undefined ? one : bytes(rest)) : bytes(s), ...at(from) }); continue;
    }
    if (c === "[" && /^\[=*\[/.test(text.slice(i, i + 20))) { const l = line, col = from - start + 1, next = /^\[=*\[\r?\n/.test(text.slice(i, i + 24)), s = bytes(long(from)); out.push({ k: "string", v: s, line: l, col, end: col + 2, ...(next ? { next } : {}) }); continue; }
    const sign = text.startsWith("&&", i) || text.startsWith("||", i) ? null : SIGNS.find((s) => text.startsWith(s, i));
    if (!sign) { i++; throw new LuaError(c === "!" ? 'Lua writes "not", and "~=" for "different"' : c === "&" || c === "|" ? 'Lua writes "and" and "or"' : `"${c}" is not part of Lua`, at(from)); }
    i += sign.length; out.push({ k: sign, v: sign, ...at(from) });
  }
  out.push({ k: "<end>", v: "", line, col: i - start + 1, end: i - start + 2 });
  return out;
}

const BINARY = { or: [1, 1], and: [2, 2], "<": [3, 3], ">": [3, 3], "<=": [3, 3], ">=": [3, 3], "~=": [3, 3], "==": [3, 3], "|": [4, 4], "~": [5, 5], "&": [6, 6], "<<": [7, 7], ">>": [7, 7], "..": [9, 8], "+": [10, 10], "-": [10, 10], "*": [11, 11], "/": [11, 11], "//": [11, 11], "%": [11, 11], "^": [14, 13] }, UNARY = 12;
/** → { body: [statements] } */
export function parse(text) {
  const list = tokens(text); let p = 0;
  const peek = (n = 0) => list[Math.min(p + n, list.length - 1)], next = () => list[p < list.length - 1 ? p++ : p], is = (k) => peek().k === k, take = (k) => is(k) ? next() : null;
  const show = (t) => t.k === "<end>" ? "the end of the script" : `"${t.v}"`;
  const need = (k, why = "", open = null) => { const t = take(k); if (t) return t; const f = peek(); if (f.k === "=" && (k === "then" || k === "do" || k === ")")) throw new LuaError('To compare write "==": one "=" gives a value to a name', f); throw new LuaError(`${k === "name" ? "A name" : `"${k}"`} is expected here${why}, not ${show(f)}${open && open.line !== f.line ? ` (it closes "${open.v}" at line ${open.line})` : ""}`, f); };
  const span = (a, extra) => { const b = list[Math.max(0, p - 1)]; return { line: a.line, col: a.col, end: b.line === a.line ? b.end : a.end, ...extra }; };

  const block = (...ends) => {
    const body = [];
    while (!ends.includes(peek().k)) {
      if (is("<end>")) { if (ends.includes("<end>")) break; return body; }
      if (take(";")) continue;
      body.push(statement()); if (body.at(-1).k === "return") { take(";"); if (![...ends, "<end>"].includes(peek().k)) throw new LuaError('"return" must be the last thing before "end"', body.at(-1)); }
    }
    return body;
  };
  let dots = true;
  // (a, b, ...) body end → a function without a name. at: the word it starts with.
  const func = (at, title, method = false) => {
    const open = need("("), params = method ? [{ k: "param", name: "self", line: at.line, col: at.col, end: at.end, hidden: true }] : [], keep = dots; dots = false;
    if (!is(")")) do { if (take("...")) { dots = true; break; } const t = need("name"); params.push({ k: "param", name: t.v, line: t.line, col: t.col, end: t.end }); } while (take(","));
    need(")", "", open); const body = block("end"), last = need("end", "", at), more = dots; dots = keep; return { k: "func", title, params, dots: more, body, line: at.line, col: at.col, end: at.end, last: last.line };
  };
  const statement = () => {
    const t = peek();
    switch (t.k) {
      case "local": {
        next();
        if (is("function")) { const f = next(), n = need("name"); return { ...span(t), k: "localfunc", name: n.v, at: n, func: func(f, n.v) }; }
        const names = []; do { const n = need("name"), x = { name: n.v, line: n.line, col: n.col, end: n.end }; if (take("<")) { const a = need("name"); need(">"); if (a.v !== "const" && a.v !== "close") throw new LuaError(`"<${a.v}>" is not known: there are <const> and <close>`, a); x.attr = a.v; } names.push(x); } while (take(","));
        return span(t, { k: "local", names, values: take("=") ? exprs() : [] });
      }
      case "function": {
        next(); const n = need("name", " after \"function\""); let target = span(n, { k: "name", name: n.v }), title = n.v, method = false, last = n;
        while (is(".") || is(":")) { const s = next(), m = need("name", ` after "${s.v}"`); target = span(n, { k: "field", of: target, name: m.v, at: m }); title += s.v + m.v; last = m; if (s.k === ":") { method = true; break; } }
        return { ...span(t), k: "function", name: target.k === "name" ? n.v : null, target, at: last, func: func(t, title, method) };
      }
      case "if": {
        const parts = []; let other = null; next();
        const c = expr(); need("then", " after the condition"); parts.push({ test: c, body: block("elseif", "else", "end") });
        for (;;) { if (take("elseif")) { const e = expr(); need("then", " after the condition"); parts.push({ test: e, body: block("elseif", "else", "end") }); } else if (is("else")) { const w = next(), apart = is("if") && peek().line === w.line ? peek() : null; other = block("end"); if (apart && !is("end")) throw new LuaError('Write "elseif" as one word, or give this "if" its own "end"', apart); need("end", "", t); break; } else { need("end", "", t); break; } }
        return { line: t.line, col: t.col, end: t.end, k: "if", parts, other };
      }
      case "while": { next(); const test = expr(); need("do", " after the condition"); const body = block("end"); need("end", "", t); return { line: t.line, col: t.col, end: t.end, k: "while", test, body }; }
      case "repeat": { next(); const body = block("until"); need("until", "", t); return { line: t.line, col: t.col, end: t.end, k: "repeat", body, test: expr() }; }
      case "do": { next(); const body = block("end"); need("end", "", t); return { line: t.line, col: t.col, end: t.end, k: "do", body }; }
      case "for": {
        next(); const names = []; do { const n = need("name"); names.push({ name: n.v, line: n.line, col: n.col, end: n.end }); } while (take(","));
        if (names.length === 1 && take("=")) { const from = expr(); need(",", " after the first number"); const to = expr(), step = take(",") ? expr() : null; need("do"); const body = block("end"); need("end", "", t); return { line: t.line, col: t.col, end: t.end, k: "for", v: names[0], from, to, step, body }; }
        need("in"); const list = exprs(); need("do"); const body = block("end"); need("end", "", t); return { line: t.line, col: t.col, end: t.end, k: "each", names, list, body };
      }
      case "return": { next(); return span(t, { k: "return", values: ["end", "else", "elseif", "until", "<end>", ";"].includes(peek().k) ? [] : exprs() }); }
      case "break": next(); return span(t, { k: "break" });
      case "goto": { next(); const n = need("name", " after \"goto\""); return span(t, { k: "goto", name: n.v }); }
      case "::": { next(); const n = need("name", " after \"::\""); need("::"); return span(t, { k: "label", name: n.v }); }
    }
    const e = suffixed();
    if (is("=") || is(",")) {
      const targets = [e]; while (take(",")) targets.push(suffixed()); const eq = need("="); if (is("=")) throw new LuaError('Write "==" as one sign', eq); const values = exprs();
      for (const x of targets) if (!["name", "field", "index"].includes(x.k)) throw new LuaError("Only a name can be given a value", x);
      return span(t, { k: "assign", targets, values });
    }
    if (e.k !== "call" && e.k !== "method") {
      const f = peek(); if (["+", "-", "*", "/", "..", "%"].includes(f.k) && peek(1).k === "=") throw new LuaError(`Lua has no "${f.k}=": write "${e.name || "x"} = ${e.name || "x"} ${f.k} …"`, f);
      throw new LuaError(e.k === "name" ? `"${e.name}" does nothing by itself. ${f.k === "name" || f.k === "string" ? "Is there a mistake in the word before?" : `To call it write "${e.name}()", to change it write "${e.name} = …"`}` : e.k === "field" && ["number", "string", "name", "true", "false"].includes(f.k) && f.line === e.line ? `To call it write "${e.of.name || "…"}${e.of.name === "self" ? ":" : "."}${e.name}(…)"` : "This does nothing by itself", e);
    }
    return { ...e, k: "do-call", call: e };
  };
  const exprs = () => { const out = [expr()]; while (take(",")) out.push(expr()); return out; };
  const suffixed = () => {
    const t = peek(); let e;
    if (is("name")) { next(); e = span(t, { k: "name", name: t.v }); }
    else if (take("(")) { e = expr(); need(")", "", t); e = { ...e, wrapped: true, ...span(t) }; }
    else throw new LuaError(t.k === "<end>" ? 'The script ends too early: an "end" may be missing' : t.k === "=" ? 'A name is expected before "="' : ["end", "else", "elseif", "until"].includes(t.k) ? `"${t.v}" closes nothing here` : `${show(t)} cannot be here`, t);
    for (;;) {
      if (take(".")) { const n = need("name", " after \".\""); e = span(t, { k: "field", of: e, name: n.v, at: n }); }
      else if (is("[")) { const o = next(), i = expr(); need("]", "", o); e = span(t, { k: "index", of: e, i }); }
      else if (take(":")) { const n = need("name", " after \":\""); e = span(t, { k: "method", of: e, name: n.v, at: n, args: callArgs() }); }
      else if (is("(") || is("string") || is("{")) { if (is("(") && peek().line !== list[p - 1].line) break; e = span(t, { k: "call", of: e, args: callArgs() }); }
      else return e;
    }
    return e;
  };
  const callArgs = () => {
    if (is("string")) return [primary()]; if (is("{")) return [primary()];
    const o = need("(", " to call it"), out = []; if (!is(")")) do out.push(expr()); while (take(",")); need(")", "", o); return out;
  };
  const primary = () => {
    const t = peek();
    switch (t.k) {
      case "number": next(); return span(t, { k: "number", v: t.v });
      case "string": next(); return span(t, t.next ? { k: "string", v: t.v, next: true } : { k: "string", v: t.v });
      case "true": case "false": next(); return span(t, { k: "bool", v: t.k === "true" });
      case "nil": next(); return span(t, { k: "nil" });
      case "{": {
        next(); const items = [];
        while (!is("}")) {
          if (is("name") && peek(1).k === "=") { const n = next(); next(); items.push({ key: n.v, at: n, value: expr() }); }
          else if (is("[")) { const o = next(), index = expr(); need("]", "", o); need("=", " after \"]\""); items.push({ index, value: expr() }); }
          else items.push({ value: expr() });
          if (!take(",") && !take(";")) break;
        }
        need("}", "", t); return span(t, { k: "table", items });
      }
      case "function": next(); return func(t, "");
      case "...": if (!dots) throw new LuaError('"..." can only be used in a function that has it between its brackets', t); next(); return span(t, { k: "dots" });
    }
    return suffixed();
  };
  const expr = (limit = 0) => {
    const t = peek(); let left;
    if (["not", "-", "#", "~"].includes(t.k)) { next(); const v = expr(UNARY); left = t.k === "-" && v.k === "number" ? span(t, { k: "number", v: -v.v }) : span(t, { k: "unary", op: t.k, v }); } else left = primary();
    for (;;) { const o = peek(), pr = BINARY[o.k]; if (!pr || pr[0] <= limit) return left; next(); const right = expr(pr[1]); left = { k: "binary", op: o.k, a: left, b: right, line: left.line, col: left.col, end: right.line === left.line ? right.end : o.end, at: o }; }
  };
  const body = block("<end>"); if (!is("<end>")) throw new LuaError(`${show(peek())} closes nothing here`, peek());
  return { body };
}

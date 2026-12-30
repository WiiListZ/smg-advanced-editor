// Reads C++ into words, as the preprocessor of the compiler of Syati does: includes, conditions and macros.
export class CxxError extends Error { constructor(message, at) { super(message); this.at = at; } }
const WORD = /((?:[ \t\r\f\v]|\\\r?\n)+)|(\n)|(\/\/(?:\\\r?\n|[^\n])*)|(\/\*[^]*?\*\/)|((?!L["'])[A-Za-z_$][\w$]*)|((?:0[xX][\da-fA-F]+|0[bB][01]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)[uUlLfF]*)|(L?"(?:\\[^]|[^"\\\n])*")|(L?'(?:\\[^]|[^'\\\n])*')|(<<=|>>=|\.\.\.|->\*|::|->|\+\+|--|<<|>>|<=|>=|==|!=|&&|\|\||\+=|-=|\*=|\/=|%=|&=|\|=|\^=|\.\*|##|[^])/y;
/** k: "id", "num", "str", "chr" or "p". nl: the first one on its line. sp: something empty before it. c: what comments before it say. */
export function lex(text, file) {
  const out = []; let line = 1, nl = true, sp = false, c = null; WORD.lastIndex = 0;
  for (let m; WORD.lastIndex < text.length && (m = WORD.exec(text)); ) {
    if (m[1] !== undefined) { sp = true; if (m[1].includes("\n")) line += m[1].split("\n").length - 1; continue; } if (m[2]) { line++; nl = true; sp = true; continue; }
    if (m[3] !== undefined || m[4] !== undefined) { (c ||= []).push({ v: m[0], line, own: nl }); line += m[0].split("\n").length - 1; sp = true; continue; }
    const k = m[5] ? "id" : m[6] ? "num" : m[7] ? "str" : m[8] ? "chr" : "p"; out.push({ k, v: m[0], file, line, nl, sp, c }); nl = sp = false; c = null; line += m[0].includes("\n") ? m[0].split("\n").length - 1 : 0;
  }
  return out;
}
/** The words of a file cut where a line begins with "#": [{ d: words of the line }, { t: words }, …] */
function pieces(tokens) { const out = []; let i = 0, run = null; while (i < tokens.length) { if (tokens[i].nl && tokens[i].v === "#") { let j = i + 1; while (j < tokens.length && !tokens[j].nl) j++; out.push({ d: tokens.slice(i + 1, j), line: tokens[i].line }); run = null; i = j; } else { if (!run) out.push(run = { t: [] }); run.t.push(tokens[i++]); } } return out; }

const KEPT = /^km(Write|CondWrite|Branch|Call|PatchExit|Hook|Identifier)/; // what Kamek's macros say is read as it is written
export class Pre {
  /** find(name, from, quoted) → { path, text } or null. defines: { NAME: "text" } */
  constructor(find, defines = {}) { this.find = find; this.defines = defines; this.files = new Map(); this.done = new Set(); this.missing = new Map(); this.reset(); }
  reset() { this.macros = new Map(); for (const [k, v] of Object.entries(this.defines)) this.macros.set(k, { params: null, body: lex(String(v), "") }); this.once = new Set(); this.count ??= 0; }
  load(path, text) { if (!this.files.has(path)) this.files.set(path, pieces(lex(text.replace(/^\ufeff|^\xef\xbb\xbf/, ""), path))); return this.files.get(path); }
  /** The words of a file with everything it includes. A header already given to someone else only leaves its macros. */
  unit(path, text) { this.reset(); const out = []; this.file(path, text, out); return out; }
  file(path, text, out, deep = 0) {
    if (this.once.has(path)) return; const list = this.load(path, text), quiet = !out || this.done.has(path); if (/\.h(pp|xx)?$/i.test(path)) this.done.add(path); if (deep > 180) throw new CxxError("Files include one another without end", { file: path, line: 1 });
    const stack = []; let on = true;
    for (const p of list) {
      if (p.t) { if (on && !quiet) for (const t of this.expand(p.t)) out.push(t); continue; }
      const [h, ...rest] = p.d, name = h?.v; if (!h) continue;
      if (name === "ifdef" || name === "ifndef" || name === "if") { const yes = on && (name === "if" ? !!this.value(rest) : this.macros.has(rest[0]?.v) === (name === "ifdef")); stack.push({ was: on, taken: yes }); on = yes; }
      else if (name === "elif") { const s = stack.at(-1); if (!s) continue; on = s.was && !s.taken && !!this.value(rest); if (on) s.taken = true; } else if (name === "else") { const s = stack.at(-1); if (!s) continue; on = s.was && !s.taken; s.taken = true; } else if (name === "endif") { const s = stack.pop(); if (s) on = s.was; }
      else if (!on) continue;
      else if (name === "define") { const n = rest[0]; if (!n || KEPT.test(n.v)) continue; if (rest[1]?.v === "(" && !rest[1].sp) { const end = rest.findIndex((t) => t.v === ")"), params = rest.slice(2, end).filter((t) => t.v !== ",").map((t) => t.v); this.macros.set(n.v, { params, body: rest.slice(end + 1) }); } else this.macros.set(n.v, { params: null, body: rest.slice(1) }); }
      else if (name === "undef") this.macros.delete(rest[0]?.v); else if (name === "pragma") { if (rest[0]?.v === "once") this.once.add(path); }
      else if (name === "include") {
        let q = rest[0], what = null, quoted = true; if (q?.k === "str") what = q.v.slice(1, -1); else if (q?.v === "<") { what = rest.slice(1, rest.findIndex((t) => t.v === ">")).map((t) => (t.sp ? " " : "") + t.v).join("").trim(); quoted = false; } else if (q) { const e = this.expand(rest); if (e[0]?.k === "str") what = e[0].v.slice(1, -1); } if (!what) continue;
        const f = this.find(what.replaceAll("\\", "/"), path, quoted); if (f) this.file(f.path, f.text, quiet && !out ? null : out, deep + 1); else if (!this.missing.has(what)) this.missing.set(what, { file: path, line: p.line });
      } else if (name === "error") throw new CxxError(rest.map((t) => t.v).join(" "), { file: path, line: p.line });
    }
  }
  /** Macros put in the place of their names. */
  expand(list) {
    const out = [], todo = [...list].reverse();
    while (todo.length) {
      const t = todo.pop(), m = t.k === "id" && !t.hide?.has(t.v) ? this.macros.get(t.v) : null; if (t.k === "id" && t.v === "__LINE__") { out.push({ ...t, k: "num", v: String(t.line) }); continue; } if (t.k === "id" && t.v === "__FILE__") { out.push({ ...t, k: "str", v: `"${t.file.split("/").pop()}"` }); continue; } if (t.k === "id" && t.v === "__COUNTER__") { out.push({ ...t, k: "num", v: String(this.count++) }); continue; }
      if (!m) { out.push(t); continue; } const hide = new Set(t.hide || []); hide.add(t.v); let body = m.body;
      if (m.params) {
        if (todo.at(-1)?.v !== "(") { out.push(t); continue; } todo.pop(); const args = [[]]; let depth = 0;
        for (;;) { if (!todo.length) throw new CxxError(`The macro ${t.v} has no ")"`, t); const x = todo.pop(); if (x.v === "(" && x.k === "p") depth++; if (x.v === ")" && x.k === "p" && depth-- === 0) break; if (x.v === "," && x.k === "p" && !depth && !(m.params.at(-1) === "..." && args.length >= m.params.length)) args.push([]); else args.at(-1).push(x); }
        const at = new Map(m.params.map((p, i) => [p === "..." ? "__VA_ARGS__" : p, args[i] || []])), full = new Map(); body = [];
        for (let i = 0; i < m.body.length; i++) {
          const x = m.body[i], next = m.body[i + 1]; if (x.v === "#" && next && at.has(next.v)) { body.push({ ...x, k: "str", v: JSON.stringify(at.get(next.v).map((y, k) => (k && (y.sp || y.nl) ? " " : "") + y.v).join("")) }); i++; continue; }
          if (at.has(x.v) && x.k === "id") { const glued = m.body[i - 1]?.v === "##" || next?.v === "##"; if (glued) body.push(...at.get(x.v)); else { if (!full.has(x.v)) full.set(x.v, this.expand(at.get(x.v))); body.push(...full.get(x.v).map((y, k) => (k ? y : { ...y, sp: x.sp }))); } continue; } body.push(x);
        }
      }
      const glue = []; for (let i = 0; i < body.length; i++) { if (body[i].v === "##" && glue.length && body[i + 1]) { const a = glue.pop(), b = body[++i], v = a.v + b.v; glue.push({ ...a, k: /^[A-Za-z_]/.test(v) ? "id" : /^\d/.test(v) ? "num" : a.k, v }); } else if (body[i].v !== "##") glue.push(body[i]); }
      for (let i = glue.length - 1; i >= 0; i--) todo.push({ ...glue[i], file: t.file, line: t.line, nl: i ? glue[i].nl && false : t.nl, sp: i ? glue[i].sp : t.sp, c: i ? null : t.c, hide: glue[i].hide ? new Set([...glue[i].hide, ...hide]) : hide, from: t.v });
    }
    return out;
  }
  /** What an #if says. */
  value(list) {
    const l = []; for (let i = 0; i < list.length; i++) { if (list[i].v === "defined") { const b = list[i + 1]?.v === "(", n = list[i + (b ? 2 : 1)]; l.push({ k: "num", v: this.macros.has(n?.v) ? "1" : "0" }); i += b ? 3 : 1; } else l.push(list[i]); }
    const e = this.expand(l); let i = 0; const RANK = { "||": 1, "&&": 2, "|": 3, "^": 4, "&": 5, "==": 6, "!=": 6, "<": 7, ">": 7, "<=": 7, ">=": 7, "<<": 8, ">>": 8, "+": 9, "-": 9, "*": 10, "/": 10, "%": 10 };
    const one = () => { const t = e[i++]; if (!t) return 0; if (t.v === "!") return one() ? 0 : 1; if (t.v === "-") return -one(); if (t.v === "+") return one(); if (t.v === "~") return ~one(); if (t.v === "(") { const v = all(0); i++; return v; } return t.k === "num" ? number(t.v).v : t.v === "true" ? 1 : 0; };
    const all = (low) => { let a = one(); while (e[i] && RANK[e[i].v] > low) { const op = e[i++].v, b = all(RANK[op]); a = op === "||" ? +(a || b) : op === "&&" ? +(a && b) : op === "==" ? +(a === b) : op === "!=" ? +(a !== b) : op === "<" ? +(a < b) : op === ">" ? +(a > b) : op === "<=" ? +(a <= b) : op === ">=" ? +(a >= b) : op === "+" ? a + b : op === "-" ? a - b : op === "*" ? a * b : op === "/" ? Math.trunc(a / b) : op === "%" ? a % b : op === "<<" ? a << b : op === ">>" ? a >> b : op === "&" ? a & b : op === "|" ? a | b : a ^ b; } return a; }; return all(0);
  }
}
/** "0x10u" → { v, t: name of its type } */
export function number(s) {
  if (/^0b/i.test(s)) { const n = parseInt(s.slice(2), 2); return { v: n, t: n > 0x7fffffff ? "uint" : "int" }; }
  const m = /^(.*?)([uUlLfF]*)$/.exec(/^0x/i.test(s) ? s.replace(/[fF]+$/, (f) => f.toUpperCase()) : s), hex = /^0x/i.test(s), body = hex ? /^0x[\da-f]+/i.exec(s)[0] : m[1], tail = (hex ? s.slice(body.length) : m[2]).toLowerCase(), real = !hex && /[.eE]/.test(body);
  if (real || (!hex && tail.includes("f"))) return { v: Number(body), t: tail.includes("f") ? "float" : "double" }; const big = hex || !/^0\d/.test(body) ? Number(body) : parseInt(body, 8), u = tail.includes("u"), l = tail.includes("l"), ll = tail.includes("ll");
  return { v: big, t: ll || big > 0xffffffff ? (u ? "ullong" : "llong") : l ? (u || big > 0x7fffffff ? "ulong" : "long") : u || (big > 0x7fffffff && hex) ? "uint" : big > 0x7fffffff ? "ulong" : "int" };
}
const ESC = { n: 10, t: 9, r: 13, a: 7, b: 8, f: 12, v: 11, 0: 0, "\\": 92, "'": 39, '"': 34, "?": 63 };
/** The bytes of a text between quotes, one for each letter of what comes out. */
export function unquote(s) { const inner = s.replace(/^L/, "").slice(1, -1); return inner.replace(/\\(x[\da-fA-F]+|[0-7]{1,3}|\r?\n|[^])/g, (all, e) => (e[0] === "x" ? String.fromCharCode(parseInt(e.slice(1), 16) & 255) : /^[0-7]/.test(e) ? String.fromCharCode(parseInt(e, 8) & 255) : /\n/.test(e) ? "" : ESC[e] !== undefined ? String.fromCharCode(ESC[e]) : e)); }

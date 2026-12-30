// The types of C++: how big each one is on the console, where the members of a class are, how the compiler
// writes them in the name of a function.
const BASIC = { void: [0, "v"], bool: [1, "b"], char: [1, "c"], schar: [1, "Sc"], uchar: [1, "Uc"], short: [2, "s"], ushort: [2, "Us"], int: [4, "i"], uint: [4, "Ui"], long: [4, "l"], ulong: [4, "Ul"], llong: [8, "x"], ullong: [8, "Ux"], float: [4, "f"], double: [8, "d"], ldouble: [8, "r"], wchar: [2, "w"] };
const made = new Map(), basic = (n) => { if (!made.has(n)) made.set(n, { k: "b", n }); return made.get(n); };
export const T = Object.fromEntries(Object.keys(BASIC).map((n) => [n, basic(n)]));
export const ptr = (to) => ({ k: "ptr", to }), ref = (to) => (to.k === "ref" ? to : { k: "ref", to }), arr = (of, n) => ({ k: "arr", of, n }), konst = (t) => (t.c || t.k === "ref" ? t : t.k === "arr" ? arr(konst(t.of), t.n) : { ...t, c: true }), cls = (d) => ({ k: "cls", d });
export const plain = (t) => (t.c || t.v ? { ...t, c: undefined, v: undefined } : t), value = (t) => plain(t.k === "ref" ? t.to : t);
export const isInt = (t) => t.k === "enum" || (t.k === "b" && !["void", "float", "double", "ldouble"].includes(t.n)), isReal = (t) => t.k === "b" && ["float", "double", "ldouble"].includes(t.n), isNum = (t) => isInt(t) || isReal(t), isVoid = (t) => t.k === "b" && t.n === "void", isBool = (t) => t.k === "b" && t.n === "bool";
export const isUnsigned = (t) => t.k === "b" && /^u|^bool|^wchar/.test(t.n), isChar = (t) => t.k === "b" && /char$/.test(t.n) && t.n !== "wchar", isPtr = (t) => t.k === "ptr" || t.k === "arr", isText = (t) => t.k === "ptr" && isChar(t.to) && !!t.to.c, isWide = (t) => t.k === "ptr" && t.to.k === "b" && t.to.n === "wchar" && !!t.to.c;
export const decay = (t) => (t.k === "arr" ? ptr(t.of) : t.k === "fn" ? ptr(t) : t);

export function sizeOf(t) {
  if (t.k === "b") return BASIC[t.n][0]; if (t.k === "ptr" || t.k === "ref" || t.k === "enum") return 4; if (t.k === "mptr") return t.to.k === "fn" ? 12 : 4; if (t.k === "arr") return (t.n || 0) * sizeOf(t.of); if (t.k === "cls") return layout(t.d).size; return 4;
}
export function alignOf(t) { return t.k === "arr" ? alignOf(t.of) : t.k === "cls" ? layout(t.d).align : t.k === "mptr" ? 4 : Math.max(1, Math.min(8, sizeOf(t))); }

const up = (n, a) => Math.ceil(n / a) * a;
/** Where everything of a class is: { size, align, own: where its members begin, vptr: where its table is, slots: [method…], others: the tables of the classes it comes from after the first, [{ d, at, slots }] } */
export function layout(d) {
  if (d.layout) return d.layout; if (!d.complete) { return { size: 0, align: 1, vptr: -1, slots: [], others: [], own: 0, unknown: true }; }
  const l = { size: 0, align: 1, vptr: -1, slots: [], others: [], own: 0, bases: [] }; d.layout = l; let at = 0, bits = null;
  for (const b of d.bases) { const p = layout(b.d); at = up(at, p.align); if (b === d.bases[0]) { l.vptr = p.vptr; l.slots = [...p.slots]; } else if (p.slots.length) l.others.push({ d: b.d, at, slots: [...p.slots] }); for (const o of p.others) l.others.push({ d: o.d, at: at + o.at, slots: [...o.slots] }); l.bases.push({ d: b.d, at }); at += p.empty ? 0 : p.size; l.align = Math.max(l.align, p.align); }
  l.own = at; let first = true;
  for (const m of d.members) {
    if (m.k === "fn") {
      if (m.f.static || m.f.ctor) continue; for (const o of l.others) { const i = o.slots.findIndex((s) => (m.f.dtor ? s.dtor : s.name === m.f.name && same(s, m.f))); if (i >= 0) { o.slots[i] = m.f; m.f.virtual = true; } } const old = m.f.dtor ? l.slots.findIndex((s) => s.dtor) : l.slots.findIndex((s) => s.name === m.f.name && same(s, m.f));
      if (old >= 0) { m.f.virtual = true; m.f.slot = old; l.slots[old] = m.f; continue; } if (!m.f.virtual) continue;
      if (l.vptr < 0) { at = up(at, 4); l.vptr = at; at += 4; l.align = Math.max(l.align, 4); bits = null; } m.f.slot = l.slots.length; l.slots.push(m.f); continue;
    }
    const f = m.v; if (f.static) continue; first = false; const s = sizeOf(f.t), a = alignOf(f.t);
    if (f.bits !== undefined) {
      if (f.bits === 0) { bits = null; continue; } if (!bits || bits.size !== s || bits.used + f.bits > s * 8) { at = d.union ? 0 : up(at, a); bits = { at, size: s, used: 0 }; if (d.union) l.size = Math.max(l.size, s); else at += s; } f.at = bits.at; f.shift = s * 8 - bits.used - f.bits; bits.used += f.bits; l.align = Math.max(l.align, a); continue;
    }
    bits = null; l.align = Math.max(l.align, a); if (d.union) { f.at = 0; l.size = Math.max(l.size, s); continue; } at = up(at, a); f.at = at; at += s;
  }
  if (d.dtorVirtual) { /* said by the class itself */ } l.empty = !d.union && at === 0; l.size = up(Math.max(d.union ? l.size : at, 1), l.align); return l;
}
export const same = (a, b) => a.t.params.length === b.t.params.length && !!a.t.c === !!b.t.c && a.t.params.every((p, i) => key(plain(p)) === key(plain(b.t.params[i])));

// ---- The names of the compiler
const word = (s) => `${s.length}${s}`;
export function classCode(d) { const path = d.path.map(word); return path.length > 1 ? `Q${path.length}${path.join("")}` : path[0]; }
export function code(t) {
  const c = t.c && t.k !== "ref" && t.k !== "arr" ? "C" : "", v = t.v ? "V" : "";
  switch (t.k) {
    case "b": return c + v + BASIC[t.n][1]; case "ptr": return `${c}${v}P${code(t.to)}`; case "ref": return `R${code(t.to)}`; case "arr": return `A${t.n || 0}_${code(t.of)}`;
    case "cls": case "enum": return c + v + classCode(t.d); case "fn": return `F${codes(t)}_${code(t.ret)}`; case "mptr": return t.to.k === "fn" ? `${c}M${classCode(t.d)}FPCvP${t.to.c ? "C" : ""}v${t.to.params.map((p) => code(plain(p))).join("")}_${code(t.to.ret)}` : `${c}M${classCode(t.d)}${code(t.to)}`;
    case "val": return String(t.n); case "tp": return t.name; default: return "?";
  }
}
const codes = (t) => (t.params.map((p) => code(p.k === "arr" ? ptr(p.of) : p.k === "fn" ? ptr(p) : plain(p))).join("") + (t.va ? "e" : "") || "v");
const OPERATORS = { "+": "pl", "-": "mi", "*": "ml", "/": "dv", "%": "md", "^": "er", "&": "ad", "|": "or", "~": "co", "!": "nt", "=": "as", "<": "lt", ">": "gt", "+=": "apl", "-=": "ami", "*=": "amu", "/=": "adv", "%=": "amd", "^=": "aer", "&=": "aad", "|=": "aor", "<<": "ls", ">>": "rs", ">>=": "ars", "<<=": "als", "==": "eq", "!=": "ne", "<=": "le", ">=": "ge", "&&": "aa", "||": "oo", "++": "pp", "--": "mm", "()": "cl", "[]": "vc", "->": "rf", ",": "cm", new: "nw", delete: "dl", "new[]": "nwa", "delete[]": "dla" };
/** The name of a function or of something kept in the game, as in Syati's list of symbols. */
export function symbolOf(d) {
  if (d.symbol) return d.symbol; const path = d.owner?.path || [], own = path.length ? classCode({ path }) : ""; if (d.d === "var") return (d.symbol = own ? `${d.name}__${own}` : d.name); if (d.c) return (d.symbol = d.name);
  const name = d.ctor ? "__ct" : d.dtor ? "__dt" : d.op ? (d.op === "conv" ? `__op${code(d.t.ret)}` : `__${OPERATORS[d.op]}`) : d.name, args = d.targs ? `<${d.targs.map(code).join(",")}>` : "";
  return (d.symbol = `${name}${args}__${own}${d.t.c ? "C" : ""}F${codes(d.t)}${d.targs ? (d.ctor ? "_Pv" : `_${code(d.t.ret)}`) : ""}`);
}
/** A text that is the same for the same type. */
export function key(t) { return t.k === "tp" ? `?${t.name}` : t.k === "dep" ? `dep(${t.d.path.join("::")}<${t.args.map(key)}>)` : code(t); }

/** The type as the scripts write it. */
const SHORT = { bool: "bool", char: "s8", schar: "s8", uchar: "u8", short: "s16", ushort: "u16", int: "s32", uint: "u32", long: "s32", ulong: "u32", llong: "s64", ullong: "u64", float: "f32", double: "f64", ldouble: "f64", wchar: "u16", void: "void" };
export const className = (d) => d.path.map((p) => p.replace(/@unnamed@(\w+?)_cpp@/, "$1")).join("::").replace(/</g, "[").replace(/>/g, "]").replace(/,/g, ";").replace(/\[/g, "_").replace(/\]|;/g, "_").replace(/[^\w:]/g, "_");
export function said(t) {
  switch (t.k) { case "b": return SHORT[t.n]; case "enum": return "s32"; case "cls": return isVec(t) ? "vec" : className(t.d); case "ref": return said(ptr(t.to)); case "arr": { let n = "", x = t; while (x.k === "arr") { n += `[${x.n || 0}]`; x = x.of; } return said(x) + n; } case "fn": return `fn (${t.params.map((p) => said(decay(p))).join(", ")})${isVoid(t.ret) ? "" : ` -> ${given(t.ret)}`}`; case "mptr": return t.to.k === "fn" ? "u32[3]" : "s32"; case "ptr": return isText(t) ? "text" : isWide(t) ? "wide" : isVoid(t.to) ? "void*" : t.to.k === "fn" ? said(t.to) : `${said(t.to)}*`; default: return "u32"; }
}
/** What a function gives back: a whole class comes in the memory the caller gave. */
export const given = (t) => (t.k === "cls" ? `=${said(t)}` : said(t));
export const isVec = (t) => t.k === "cls" && (t.d.isVec ??= t.d.path.join("::") === "JGeometry::TVec3<f>" || t.d.path.join("::") === "Vec");

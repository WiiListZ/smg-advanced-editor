// What a script asks of the C++ of the game: places by their name in Syati's list of symbols, what a
// function takes and gives back, the members of a class. The names are looked up while the module is
// built, so everything here is read from the text of the script.
export const REGIONS = ["SB4E", "SB4P", "SB4J", "SB4K", "SB4W"];
/** The types every script knows. The rest are classes: with "*" they need nothing more, by themselves cpp.class has to say what is in them. */
export const TYPES = ["void", "bool", "s8", "u8", "s16", "u16", "s32", "u32", "s64", "u64", "f32", "f64", "text", "wide", "vec", "object", "int", "float", "double", "char", "address"];
const SYMBOL = /^[A-Za-z_$][\w<>,@$\-]*$/, plain = (name) => /^[A-Za-z_]\w*$/.test(name);
/** "init__9LiveActorFRC12JMapInfoIter+0x18" → { name, offset }, or null */
export function placeOf(text) { const m = /^(.*?)\s*(?:([+-])\s*(0x[\da-f]+|\d+))?$/i.exec(text.trim()); return m && SYMBOL.test(m[1]) ? { name: m[1], offset: m[3] ? (m[2] === "-" ? -1 : 1) * Number(m[3]) : 0 } : null; }

const parts = (text) => { const out = []; let depth = 0, from = 0; for (let i = 0; i < text.length; i++) { const c = text[i]; if (c === "(" || c === "<" || c === "[") depth++; else if (c === ")" || c === "]" || (c === ">" && text[i - 1] !== "-")) depth--; else if (c === "," && !depth) { out.push(text.slice(from, i)); from = i + 1; } if (depth < 0) return null; } if (depth) return null; out.push(text.slice(from)); return out.map((s) => s.trim()); };
/** What is wrong with the name of a type, or null */
export function typeError(text) {
  let t = text.trim(); if (!t) return "a type is missing"; if (t.startsWith("const ")) return typeError(t.slice(6)); if (/^fn\b/.test(t)) { const g = signatureOf(t.slice(2)); return g.error || null; }
  const m = /^(.*?)((?:\s*[*&]|\s*\[(?:0x[\da-f]+|\d+)\])*)$/i.exec(t), base = m[1].trim(), far = /[*&]/.test(m[2]); if (!/^[A-Za-z_][\w:]*(?:<.*>)?$/.test(base)) return `"${text.trim()}" is not a type`;
  return far || TYPES.includes(base) || /^[A-Z_]|::/.test(base) ? null : `"${base}" is not one of these: ${TYPES.join(", ")}. A class of the game begins with a capital letter`;
}
/** "(object, s32) -> bool", also without the brackets → { args, result, byValue } or { error } */
export function signatureOf(text) {
  let t = text.trim(), depth = 0, arrow = -1; for (let i = 0; i < t.length && arrow < 0; i++) { if (t[i] === "(" || t[i] === "<") depth++; else if (t[i] === ")" || (t[i] === ">" && t[i - 1] !== "-")) depth--; else if (!depth && t[i] === "-" && t[i + 1] === ">") arrow = i; }
  let left = (arrow < 0 ? t : t.slice(0, arrow)).trim(), right = arrow < 0 ? "" : t.slice(arrow + 2).trim(); if (left[0] === "(") { if (!left.endsWith(")")) return { error: `"${text}" has a bracket that does not close` }; left = left.slice(1, -1).trim(); }
  if (arrow >= 0 && !right) return { error: 'Write it as "object, s32 -> bool": what it takes, an arrow and what it gives back' };
  const byValue = right[0] === "="; if (byValue) right = right.slice(1).trim(); const args = left ? parts(left) : []; if (!args) return { error: `"${text}" has a bracket that does not close` }; if (args.length > 16) return { error: "16 values at most" };
  for (const a of right ? [...args, right] : args) { const e = typeError(a); if (e) return { error: e }; } return { args, result: right && right !== "void" ? right : null, byValue };
}
/** A line of cpp.class: "f32 @0x90", "u8 @0x10:3:1", "static name (…)", "virtual 0xC name (…)", "name (…)" → { symbol } or { error } */
export function memberOf(text) {
  let t = text.trim(); const at = t.lastIndexOf("@"), open = t.indexOf("("), field = at >= 0 && (open < 0 || at > open) && /^@(0x[\da-f]+|\d+)(:\d+:\d+)?$/i.test(t.slice(at));
  if (field && open < 0 || field && /^fn\b/.test(t)) { const e = typeError(t.slice(0, at)); return e ? { error: e } : { symbol: null }; }
  t = t.replace(/^static\s+/, ""); const v = /^virtual\s+(0x[\da-f]+|\d+)\s*/i.exec(t); if (v) t = t.slice(v[0].length); const m = /^([^\s(]*)\s*(\(.*)?$/s.exec(t);
  const p = m?.[1] ? placeOf(m[1]) : null; if (!m || (m[1] && !p)) return { error: `"${text}" is not a member: write "f32 @0x90", or the name of a function and what it takes, such as "kill__9LiveActorFv ()"` };
  if (!m[1] && !v) return { error: `"${text}" has no name of a function of the game` }; const g = signatureOf(m[2] || "()"); return g.error ? { error: g.error } : { symbol: p ? p.name : null };
}
/** "__vt__9LiveActor 0x64 @0" → { symbol } or { error } */
export function tableOf(text) { const m = /^([^\s@]*)\s*(0x[\da-f]+|\d+)?\s*(?:@\s*(0x[\da-f]+|\d+))?$/i.exec(text.trim()); return m && (!m[1] || SYMBOL.test(m[1])) ? { symbol: m[1] || null } : { error: 'Write the name of its table of functions, how long it is and where the object keeps it: "__vt__9LiveActor 0x64 @0"' }; }
/** What a function takes, read from its name: [true for a number with decimals], or null when the name does not say it. */
export function argumentsIn(name) {
  const m = /^[A-Za-z_]\w*?__(?:Q\d(?=\d)|)((?:\d+[A-Za-z_]\w*?)??)(C?)F(.+)$/.exec(name); if (!m) return null;
  let s = m[3], out = []; const own = /^(\d+)(\w+)$/.exec(m[1]); if (own && !/^2MR/.test(m[1]) && !/Function$/.test(m[1])) out.push("object");
  const word = () => { const q = /^Q(\d)/.exec(s), n = q ? +q[1] : 1; if (q) s = s.slice(2); let last = ""; for (let i = 0; i < n; i++) { const d = /^\d+/.exec(s); if (!d) return null; last = s.slice(d[0].length, d[0].length + +d[0]); s = s.slice(d[0].length + +d[0]); } return last; };
  while (s) {
    const p = /^([PRC]*)/.exec(s)[1]; s = s.slice(p.length); const far = /[PR]/.test(p);
    if (/^[Q\d]/.test(s)) { const w = word(); if (w === null) return null; out.push(!far ? "address" : w.startsWith("TVec3") ? "vec" : /Info|Iter|Mtx|Data|Holder|Model$|Sensor/.test(w) ? "address" : "object"); continue; }
    const b = /^(U?[lisc]|[fdbvwz])/.exec(s); if (!b) return null; s = s.slice(b[0].length); if (b[0] === "v") { if (far) out.push("address"); continue; } if (b[0] === "z") return null;
    out.push(far ? (b[0] === "c" && p.includes("C") ? "text" : "address") : b[0] === "f" ? "float" : b[0] === "d" ? "double" : b[0] === "b" ? "bool" : "int");
  }
  return out;
}

const placeText = ({ name, offset }) => { const hex = `0x${offset.toString(16).toUpperCase()}`; return name ? `${name}${offset ? `+${hex}` : ""}` : hex; };
/** Scripts that cannot live together: they change the same place of the game's code, or make an object with the same name, and only one of the
 *  two works. list: [{ name, kamek, objects }], objects: the names it makes when they are more than those in kamek → [{ a, b, places: [text], objects: [name] }] */
export function clashes(list) {
  const at = new Map(), made = new Map(), out = new Map(), pair = (a, b) => { const id = `${a}|${b}`; return out.get(id) || out.set(id, { a, b, places: [], objects: [] }).get(id); }, add = (l, x) => { if (!l.includes(x)) l.push(x); };
  for (const s of list) {
    for (const t of s.kamek.touches || []) { const k = `${t.place.name || ""}|${t.place.offset & ~3}`, l = at.get(k) || at.set(k, []).get(k), other = l.find((x) => x.name !== s.name && !(t.value !== null && x.t.value === t.value && x.t.how === t.how && x.t.place.offset === t.place.offset)); if (other) add(pair(other.name, s.name).places, placeText(t.place)); l.push({ name: s.name, t }); }
    for (const n of new Set(s.objects || s.kamek.objects || [])) { const other = made.get(n); if (other && other !== s.name) add(pair(other, s.name).objects, n); else made.set(n, s.name); }
  }
  return [...out.values()];
}

// ---- The C++
const hex = (n) => `0x${(n >>> 0).toString(16).toUpperCase().padStart(8, "0")}`, quote = (s) => `"${s.replace(/[\\"]/g, "\\$&").replace(/\r?\n/g, "\\n").replace(/\t/g, "\\t")}"`;
/** The symbols the scripts name, and those with letters C++ cannot write: these need their address in each region. */
export function symbolsOf(list) { const all = new Set(); for (const k of list) for (const s of k.symbols) all.add(s); const names = [...all].sort(); return { names, odd: names.filter((n) => !plain(n)) }; }
/** The texts of assembly in the scripts: the same one is there once. */
export const codesOf = (list) => [...new Set(list.flatMap((k) => k.codes || []))];
/** source/LuaPlaces.cpp: everything the scripts ask of the game's code. It is a file of its own, without the game's headers: these declare some of the names as functions.
 *  list: the "kamek" of each script. addresses: { SB4E: { name: address } } from Syati's lists, for the names C++ cannot write. */
export function placesFile(list, addresses = {}) {
  const { names, odd } = symbolsOf(list), strange = new Set(odd), patches = list.flatMap((k) => k.patches), codes = codesOf(list), top = names.filter((n) => !strange.has(n)).map((s) => `extern kmSymbol ${s};`);
  if (odd.length) top.push("", "// The names C++ cannot write: where they are in each region.", ...REGIONS.flatMap((r, i) => [`${i ? "#elif" : "#if"} defined(${r})`, `\t#define PLACE(${REGIONS.map((x) => x.toLowerCase()).join(", ")}) ${r.toLowerCase()}`]), "#endif");
  const base = (n) => (strange.has(n) ? `PLACE(${REGIONS.map((r) => { const a = addresses[r]?.[n]; return a ? hex(a) : "0"; }).join(", ")})` : `(u32)&${n}`), at = (p) => (p.name ? `${base(p.name)}${p.offset ? ` ${p.offset < 0 ? "-" : "+"} 0x${Math.abs(p.offset).toString(16).toUpperCase()}` : ""}` : hex(p.offset));
  const inside = patches.map((p) => { const n = { write32: "32", write16: "16", write8: "8", writeFloat: "32", nop: "32" }[p.how], word = (v) => `0x${(p.how === "writeFloat" ? new Uint32Array(new Float32Array([v]).buffer)[0] : v >>> 0).toString(16).toUpperCase()}`; return `\t${p.original === undefined ? "kmWrite" : "kmCondWrite"}${n}(${at(p.place)}, ${p.original === undefined ? "" : `${word(p.original)}, `}${p.how === "nop" ? "0x60000000" : word(p.value)}); // ${p.script}.lua:${p.line}`; });
  return ['#include "revolution/types.h"', '#include "kamek/hooks.h"', "", ...top, ...(top.length ? [""] : []), ...(inside.length ? ["// What the scripts write over the code of the game as it starts.", "namespace {", ...inside, "}", ""] : []), ...codes.flatMap((t, i) => [`// ${i ? "More" : "The"} assembly in the scripts.`, `asm void luaCode${i}() {`, "\tnofralloc", ...t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => `\t${l.replace(/#.*$/, "")}`), "}", ""]), "// The places of the game the scripts name. Written again on every build.", "namespace lua {", "\tstruct Symbol {", "\t\tconst char* name;", "\t\tu32 address;", "\t};", "\textern const Symbol cSymbols[];", "\tconst Symbol cSymbols[] = {", ...names.map((s) => `\t\t{ ${quote(s)}, ${base(s)} },`), ...codes.map((t, i) => `\t\t{ ${quote(t)}, (u32)&luaCode${i} },`), "\t\t{ NULL, 0 }", "\t};", "}", ""].join("\n");
}

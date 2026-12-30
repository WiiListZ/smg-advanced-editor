// The functions of the game itself, called with their real name: MR.startSystemSE("SE_SY_COIN", -1, -1).
import { GAME_FUNCTIONS } from "../data/game-functions.js";
const KIND = { n: "num", i: "num", b: "bool", s: "str", w: "str", v: "vec", p: "vec", o: "obj", h: "obj", y: "obj", X: "vec", Y: "num", Z: "num", W: "bool", V: "vec", N: "num", I: "num", B: "bool" };
/** Values a script does not write: 0, t and m are nothing, V N I B come back. */
const HIDDEN = "0tmVNIB", BACK = "VNIBXYZW", RESULT = { n: "num", i: "num", b: "bool", s: "str?", w: "str?", v: "vec", P: "vec?", o: "obj?", h: "obj?", y: "obj?" };
let table = null; const made = new Map();
function read() {
  if (table) return table; table = new Map(); let space = "MR";
  for (const line of GAME_FUNCTIONS.split("\n")) {
    if (line.startsWith("#")) { space = line.slice(2).trim(); continue; } const i = line.indexOf(" "); if (i < 0) continue; const name = line.slice(0, i);
    const forms = line.slice(i + 1).split(" | ").map((f) => { const j = f.indexOf(":"), l = f.slice(j + 1); return { space, result: f.slice(0, j).trim(), args: l ? l.split(",").map((a) => { const m = /^(\S)(?:=(\S+))?(?: (.+))?$/.exec(a.trim()); return { code: m[1], usual: m[2], name: m[3] }; }) : [] }; });
    table.set(name, [...(table.get(name) || []), ...forms]);
  }
  return table;
}
export const gameFunctionNames = () => [...read().keys()];
/** One function with a number of values → { key, x, forms: [{ key, x }] } of those that take that many, or { counts } */
export function gameFunction(name, count = -1) {
  const list = read().get(name); if (!list) return null;
  const forms = list.map((f, n) => form(name, f, n)).filter((f) => count < 0 || (count >= f.least && count <= f.most)); if (!forms.length) return { counts: [...new Set(list.map((f, n) => { const x = form(name, f, n); return x.most; }))].sort().join(" or ") };
  return { ...forms[0], forms };
}
function form(name, f, n) {
  const key = `MR.${name}#${n}`; if (made.has(key)) return made.get(key);
  const seen = f.args.filter((a) => !HIDDEN.includes(a.code)), used = new Set(), title = (a, i) => { let t = (a.name || { v: "place", p: "place", o: "object", h: "object", y: "screen", s: "name", w: "text", b: "yes" }[a.code] || "number").replace(/^r([A-Z])/, "$1"); if (used.has(t)) t += i + 1; used.add(t); return t; };
  const x = { a: seen.map((a, i) => `${title(a, i)}:${KIND[a.code]}${a.usual !== undefined || a.code === "p" ? `=${a.usual ?? ""}` : ""}`).join(", "), r: [f.result === "-" ? null : RESULT[f.result], ...f.args.filter((a) => BACK.includes(a.code)).map((a) => KIND[a.code])].filter(Boolean).join(","), game: f, title: `MR.${name}`, doc: `${f.space === "MR" ? "MR" : f.space}::${name} of the game.` };
  const r = { key, x, least: seen.filter((a) => a.usual === undefined && a.code !== "p").length, most: seen.length }; made.set(key, r); return r;
}
/** The C++ line that makes the call. value(i, code) gives the text for each value written by the script. */
export function gameCall(name, f, value) {
  let i = 0, o = 0; const before = [], back = [], pass = [], C = { V: "TVec3f", X: "TVec3f", N: "f32", Y: "f32", I: "s32", Z: "s32", B: "bool", W: "bool" };
  for (const a of f.args) {
    if (a.code === "0" || a.code === "t") { pass.push("NULL"); continue; } if (a.code === "m") { pass.push("(MtxPtr)NULL"); continue; }
    if (BACK.includes(a.code)) { const v = `out${o++}`; before.push(`lua::Out<${C[a.code]}> ${v}${"XYZW".includes(a.code) ? `(${value(i++, { X: "v", Y: "n", Z: "i", W: "b" }[a.code])})` : ""};`); back.push([v, a.code]); pass.push(v); continue; }
    pass.push(value(i++, a.code));
  }
  return { before, call: `${f.space}::${name}(${pass.join(", ")})`, back };
}
/** "MR.startSystemSE#0" → its entry. */
export const gameNative = (key) => { const m = /^MR\.(\w+)#(\d+)$/.exec(key), l = m && read().get(m[1]); return l?.[m[2]] ? form(m[1], l[m[2]], +m[2]).x : null; };

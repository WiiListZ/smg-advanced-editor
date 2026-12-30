// From a module of Syati written in C++ to a script: what the editor and the tests use of this folder.
import { moduleOf, neededBy, readModules, dataOf, NATIVE_DATA } from "./modules.js";
import { convert } from "./lua.js";
import { compile, goodName } from "../compile.js";

/** The headers of Syati. files: { "Game/LiveActor.h": text } counted from its include folder. */
export function headersOf(files) {
  const all = new Map(Object.entries(files).map(([p, text]) => [p.replaceAll("\\", "/").toLowerCase(), { path: `syati/include/${p.replaceAll("\\", "/")}`, text }])), START = "syati/include/";
  const flat = (p) => { const out = []; for (const x of p.replaceAll("\\", "/").split("/")) if (x === "..") out.pop(); else if (x && x !== ".") out.push(x); return out.join("/").toLowerCase(); };
  return { size: all.size, find: (name) => all.get(flat(name)) || null, near: (name, from) => (from.startsWith(START) ? all.get(flat(`${from.slice(START.length).split("/").slice(0, -1).join("/")}/${name}`)) || null : null) };
}
/** A list of symbols, "name = 0x80001234" on each line, as Map of name → address. */
export function symbolsIn(text) { const out = new Map(); for (const l of text.split("\n")) { const i = l.lastIndexOf("="); if (i > 0) out.set(l.slice(0, i).trim(), Number(l.slice(i + 1)) >>> 0); } return out; }
/** list: [{ folder, path, files: { "source/A.cpp": text } }] → the modules, with the folder they come from and what else is in it. */
export const modulesOf = (list) => list.map((x) => { const m = moduleOf(x.files, x.path); return m && Object.assign(m, { folder: x.folder, rest: x.rest || [] }); }).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
/** Names of the objects a module lets the levels have. */
export const objectsOf = (m) => [...NATIVE_DATA].flatMap((k) => (dataOf(m)[k] || []).map((r) => r.Name)).filter(Boolean);
export const firstLine = (s) => String(s || "").trim().split("\n")[0];
/** A name for the script of a module that is free. taken: (name) → a reason not to use it, or "". */
export function nameFor(m, taken = () => "") {
  let n = m.name.replace(/[^A-Za-z0-9_]+(\w?)/g, (_, c) => c.toUpperCase()).replace(/^[^A-Za-z]+/, "").slice(0, 36); if (!goodName(n)) n = "Module"; if (!taken(n)) return n; for (let i = 2; ; i++) if (!taken(`${n}${i}`)) return `${n}${i}`;
}

/** Turns one module into a script. all: every module that is here, for what this one asks of others.
 *  → { text, problems: [{ message, file, line }], functions, classes, hooks, objects: [names], lines, with: [names], missing: [{ needs, data }], errors } */
export function convertModule(m, { all = [m], headers, symbols = null, region = "E" }) {
  if (m.error) return { text: "", problems: [{ message: m.error, file: "ModuleInfo.json", line: 1 }], functions: 0, classes: 0, hooks: 0, objects: [], lines: 0, with: [], missing: [], errors: [] };
  const need = neededBy([m], all.filter((x) => x !== m)), read = readModules([m, ...need.with], { base: headers, chosen: [m], region }), r = convert(read, { chosen: [m], symbols, region }), c = compile("Converted", r.text);
  return { ...r, objects: objectsOf(m), lines: r.text.split("\n").length - 1, with: need.with.map((x) => x.name), missing: need.missing.map(({ needs, data }) => ({ needs, data: !!data })), errors: c.errors };
}

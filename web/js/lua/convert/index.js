// From a module of Syati written in C++ to a script: what the editor and the tests use of this folder.
import { moduleOf, neededBy, readModules, dataOf, NATIVE_DATA } from "./modules.js";
import { convert } from "./lua.js";
import { compile, goodName } from "../compile.js";
import { clashes } from "../kamek.js";

/** The headers of Syati. files: { "Game/LiveActor.h": text } counted from its include folder. */
export function headersOf(files) {
  const all = new Map(Object.entries(files).map(([p, text]) => [p.replaceAll("\\", "/").toLowerCase(), { path: `syati/include/${p.replaceAll("\\", "/")}`, text }])), START = "syati/include/";
  const flat = (p) => { const out = []; for (const x of p.replaceAll("\\", "/").split("/")) if (x === "..") out.pop(); else if (x && x !== ".") out.push(x); return out.join("/").toLowerCase(); };
  return { size: all.size, find: (name) => all.get(flat(name)) || null, near: (name, from) => (from.startsWith(START) ? all.get(flat(`${from.slice(START.length).split("/").slice(0, -1).join("/")}/${name}`)) || null : null) };
}
/** A list of symbols, "name = 0x80001234" on each line, as Map of name → address. */
export function symbolsIn(text) { const out = new Map(); for (const l of text.split("\n")) { const i = l.lastIndexOf("="); if (i > 0) out.set(l.slice(0, i).trim(), Number(l.slice(i + 1)) >>> 0); } return out; }
/** list: [{ folder, path, files: { "source/A.cpp": text } }] → the modules, with the folder they come from and what else is in it. */
export const modulesOf = (list) => list.map((x) => { const m = moduleOf(x.files, x.path); return m && Object.assign(m, { folder: x.folder, rest: x.rest || [], extra: x.extra || [] }); }).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
/** Names of the objects a module lets the levels have. */
export const objectsOf = (m) => [...NATIVE_DATA].flatMap((k) => (dataOf(m)[k] || []).map((r) => r.Name)).filter(Boolean);
export const firstLine = (s) => String(s || "").trim().split("\n")[0];
/** A name for the script of a module that is free. taken: (name) → a reason not to use it, or "". */
export function nameFor(m, taken = () => "") {
  let n = m.name.replace(/[^A-Za-z0-9_]+(\w?)/g, (_, c) => c.toUpperCase()).replace(/^[^A-Za-z]+/, "").slice(0, 36); if (!goodName(n)) n = "Module"; if (!taken(n)) return n; for (let i = 2; ; i++) if (!taken(`${n}${i}`)) return `${n}${i}`;
}

/** Turns one module into a script. all: every module that is here, for what this one asks of others.
 *  → { text, problems: [{ message, file, line }], functions, classes, hooks, objects: [names], lines, with: [names], missing: [{ needs, data }], errors } */
export function convertModule(m, o) {
  if (m.error) return { text: "", problems: [{ message: m.error, file: "ModuleInfo.json", line: 1 }], functions: 0, classes: 0, hooks: 0, objects: [], lines: 0, with: [], missing: [], errors: [], kamek: { touches: [] } };
  return convertModules([m], { all: [m], ...o });
}
/** Several modules into one script: what they take from others is written once for all of them. */
export function convertModules(chosen, { all = chosen, headers, symbols = null, region = "E" }) {
  const others = all.filter((x) => !chosen.includes(x)), run = (n) => convert(readModules([...chosen, ...n.with], { base: headers, chosen, region }), { chosen, symbols, region }); let need = neededBy(chosen, others), r = run(need), lost = lostIn(r);
  if (lost.length) { const more = homeOf(lost, others.filter((x) => !need.with.includes(x))); if (more.length) { need = neededBy(chosen, others, more); r = run(need); lost = lostIn(r); } } if (lost.some((n) => /__2ptF/.test(n)) && ![...chosen, ...need.with].some((x) => x.id === "PTUtils") && !need.missing.some((x) => x.needs === "PTUtils")) need.missing.push({ needs: "PTUtils" });
  const c = compile("Converted", r.text); return { ...r, objects: chosen.flatMap(objectsOf), lines: r.text.split("\n").length - 1, with: need.with.map((x) => x.name), missing: need.missing.filter((x) => !x.beside || r.problems.length).map(({ needs, data }) => ({ needs, data: !!data })), errors: c.errors, kamek: c.kamek };
}
/** Functions nobody has: the build tool puts all the modules together, and some use what another one has without saying it. */
const lostIn = (r) => r.problems.map((p) => /has no function "(\w+__\w+)"/.exec(p.message)?.[1]).filter(Boolean);
/** The modules where they are written, the ones that say they are for others first, then the smallest. */
function homeOf(lost, others) {
  const out = [], list = others.map((m) => ({ m, code: [...m.files.values()].filter((f) => /\.(cpp|cxx|c)$/i.test(f.path)).map((f) => f.text).join("\n") })).sort((a, b) => !!b.m.id - !!a.m.id || a.code.length - b.code.length);
  for (const n of new Set(lost.map((x) => x.slice(0, x.indexOf("__", 1))))) { const is = new RegExp(`(?:^|[{};])[ \\t]*(?!return\\b|else\\b)\\w[\\w:<>,*& \\t]*[*& \\t]${n}\\s*\\([^;{}]*\\)\\s*(const\\s*)?\\{`, "m"), has = (x) => is.test(x.code); if (out.some((m) => has(list.find((x) => x.m === m)))) continue; const o = list.find(has); if (o) out.push(o.m); } return out;
}
/** Which converted modules have to share a script: each would write the library they have in common over the same places of the game, and
 *  only the last one would work. list: [{ m, r }] with what convertModule gave → [[{ m, r }, …], …]. Modules that are only the library of
 *  another one here are left out: `inside` has them. */
export function together(list) {
  const inside = list.filter((x) => !x.r.objects.length && list.some((o) => o !== x && o.r.with.includes(x.m.name))), rest = list.filter((x) => !inside.includes(x)), group = new Map(rest.map((x) => [x, new Set([x])])), shares = (a, b) => a.r.with.some((n) => b.r.with.includes(n) || n === b.m.name) || b.r.with.includes(a.m.name);
  for (const c of clashes(rest.map((x, i) => ({ name: String(i), kamek: x.r.kamek }))).filter((x) => x.places.length)) { const a = rest[+c.a], b = rest[+c.b]; if (!shares(a, b) || group.get(a) === group.get(b)) continue; const all = new Set([...group.get(a), ...group.get(b)]); for (const x of all) group.set(x, all); }
  return { groups: [...new Set(group.values())].map((s) => rest.filter((x) => s.has(x))), inside };
}
/** The names of the modules a script was made from, or null when it was not made from C++. */
export function madeFrom(text) { const m = /^-- (.+), from C\+\+\.\n/.exec(text || ""); return m ? m[1].split(", ") : null; }

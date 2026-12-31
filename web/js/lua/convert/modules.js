// The modules of Syati, as its build tool sees them: which files are compiled, where headers are looked for, and
// the code it writes out of the data modules give one another.
import { Pre, lex } from "./lex.js";
import { Cxx } from "./cxx.js";

/** What the compiler itself knows. */
const BUILT_IN = 'extern "C" { float __fabsf(float); double __fabs(double); float __fnabsf(float); int __abs(int); int __cntlzw(unsigned int); double __frsqrte(double); float __fres(float); float __fsel(float, float, float); double __fmadds(double, double, double); void* __alloca(unsigned int); int __rlwinm(int, int, int, int); void __sync(); void __isync(); unsigned int __lwbrx(void*, int); void __dcbf(void*, int); void __dcbz(void*, int); int __builtin_va_info(void*); }';
const slashes = (p) => p.replaceAll("\\", "/").replace(/\/+/g, "/"), dirOf = (p) => p.slice(0, Math.max(0, p.lastIndexOf("/")));
const flat = (p) => { const out = []; for (const x of slashes(p).split("/")) if (x === "..") out.pop(); else if (x !== ".") out.push(x); return out.join("/"); };
/** Each part of the module data the editor makes by itself: no other module is needed for these. */
export const NATIVE_DATA = new Set(["NameObjFactory", "ProductMapObj"]);
/** Modules nearly all the others ask for: what they do is either done by the editor or asked for by the data that needs it. */
const FRAME = new Set(["Syati_Init", "Syati_ObjectFactories", "Syati_CommonFunctionHooks"]);
/** string.Format of C#: {0} and the braces written twice. */
const format = (s, values) => s.replace(/\{\{|\}\}|\{(\d+)\}/g, (all, n) => (all === "{{" ? "{" : all === "}}" ? "}" : values[n] ?? ""));

/** The files are read byte by byte: names and descriptions with accents are UTF-8 nearly always. */
const utf8 = (s) => { if (!/[\x80-\xff]/.test(s) || /[^\0-\xff]/.test(s)) return s; try { return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(s, (c) => c.charCodeAt(0))); } catch { return s; } };
/** One module from its files: { "source/Lift.cpp": text, … }, the names counted from its folder. */
export function moduleOf(files, dir = "") {
  const all = new Map(Object.entries(files).map(([p, t]) => [slashes(p).toLowerCase(), { path: slashes(p), text: t }])), raw = all.get("moduleinfo.json"); if (!raw) return null; let info;
  try { info = JSON.parse(utf8(raw.text).replace(/^\ufeff|^ï»¿/, "").replace(/,(\s*[\]}])/g, "$1")); } catch (e) { return { dir: slashes(dir), name: dir.split(/[\\/]/).pop(), info: {}, files: all, error: `ModuleInfo.json cannot be read: ${e.message}` }; }
  return { dir: slashes(dir), name: info.Name || dir.split(/[\\/]/).pop(), id: info.APIId || null, needs: info.RequiredAPIs || [], likes: info.OptionalAPIs || [], beside: [info.InstallDependencies || []].flat().map(String).filter((n) => !FRAME.has(n)), flags: info.CompilerFlags || [], games: info.SupportedGames || [], gives: info.ModuleData || [], asks: info.ModuleExtensionDefinition || [], info, files: all };
}
/** The names of the data a module gives to others: { NameObjFactory: [{ Name, Function, Include }] } */
export const dataOf = (m) => { const out = {}; for (const o of m.gives) if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) (out[k] ||= []).push(...(Array.isArray(v) ? v : [])); return out; };
const worksWith = (m, region) => !m.games.length || m.games.some((g) => `SB4${region}`.startsWith(String(g).slice(0, 4)) || String(g).startsWith(`SB4${region}`) || String(g) === "SB4");

/** The files the build tool writes for a module: Map of path → text. includes: whose headers it needs for them. */
function written(m, all) {
  const out = new Map(), includes = []; for (const x of m.asks) {
    const rows = NATIVE_DATA.has(x.Name) ? [] : all.flatMap((o) => (dataOf(o)[x.Name] || []).map((r) => { const v = (x.Variables || []).map((n) => r[n]); if (r.Include !== undefined && x.Variables?.includes("Include") && !includes.includes(o)) includes.push(o); return v; }));
    const line = (d, v) => { const s = format(d.ReplaceFormatData, v); return s.startsWith("#include") && s.includes('""') ? null : s; }, source = (n) => m.files.get(`codegen/${slashes(n)}`.toLowerCase())?.text;
    if (x.CodeGenSource && x.CodeGenDestination) { const at = flat(x.CodeGenDestination), t = out.get(at.toLowerCase())?.text ?? source(x.CodeGenSource); if (t === undefined) continue; out.set(at.toLowerCase(), { path: at, rows: (out.get(at.toLowerCase())?.rows || 0) + rows.length, text: (x.CodeGenData || []).reduce((s, d) => s.replaceAll(`{{${d.ReplaceTargetName}}}`, () => rows.map((v) => line(d, v)).filter((l) => l !== null).join("\n")), t) }); }
    if (x.CodeGenTemplateSources && x.CodeGenTemplateDestinations) for (const [i, to] of x.CodeGenTemplateDestinations.entries()) {
      const each = new Map(); for (const v of rows) { const at = flat(format(to, v)); (each.get(at) || each.set(at, []).get(at)).push(v); }
      for (const [at, vs] of each) { const t = source(format(x.CodeGenTemplateSources[i], vs[0])); if (t !== undefined) out.set(at.toLowerCase(), { path: at, text: (x.CodeGenData || []).reduce((s, d) => { const l = [...new Set(vs.map((v) => line(d, v)).filter((y) => y !== null))]; return s.replaceAll(`{{${d.ReplaceTargetName}}}`, () => (/List$/.test(d.ReplaceTargetName) ? l.join("\n") : l[0] || "")); }, t) }); }
    }
  }
  return { out, includes };
}

/** The name of the folder of a module, also when it comes out of a .zip of GitHub. */
const folderOf = (m) => String(m.folder || m.dir.split("/").pop() || "").replace(/-(main|master)$/i, "").toLowerCase();
/** Which other modules a set needs to be read: by the name of what they offer, because they turn data into code, or because they are to be
 *  installed with it. → { with: [module], missing: [{ module, needs, data, beside }] }. also: taken in any case. beside: nothing says that it is really used. */
export function neededBy(chosen, others, also = []) {
  const out = [...also], missing = [], todo = [...chosen, ...also], here = (m) => chosen.includes(m) || out.includes(m), take = (m) => { if (!here(m)) { out.push(m); todo.push(m); } }, all = [...chosen, ...others];
  for (let m; (m = todo.shift()); ) {
    for (const id of m.needs) { const o = all.find((x) => x.id === id); if (o) take(o); else missing.push({ module: m.name, needs: id }); }
    for (const n of m.beside) { const o = all.find((x) => x !== m && [folderOf(x), x.id?.toLowerCase(), x.name.toLowerCase()].includes(n.toLowerCase())); if (o) take(o); else if (!missing.some((x) => x.needs === n)) missing.push({ module: m.name, needs: n, beside: true }); }
    for (const k of Object.keys(dataOf(m))) { if (NATIVE_DATA.has(k)) continue; const o = all.find((x) => x.asks.some((a) => a.Name === k)); if (o) take(o); else missing.push({ module: m.name, needs: k, data: true }); }
  }
  return { with: out, missing };
}

/** Reads the C++ of modules that go together. base: { find(name) → { path, text } } the headers of Syati. chosen: the modules that are
 *  wanted; of the others what nobody gave data to is left out. → { cxx, units, notes } */
export function readModules(modules, { base, region = "E", defines = {}, chosen = modules } = {}) {
  const idle = (m, f) => { if (/\b__ctor_loc\b/.test(f.text)) return true; if (chosen.includes(m)) return false; const l = [...f.text.matchAll(/^\s*#\s*include\s*"([^"]+)"/gm)].map((x) => made.get(m).out.get(`codebuild/${x[1]}`.toLowerCase())).filter((x) => x?.rows !== undefined); return l.length > 0 && l.every((x) => !x.rows); };
  const flags = {}; for (const m of modules) for (const f of m.flags) { const d = /^-[dD]\s*(\w+)(?:=(.*))?$/.exec(f.trim()); if (d) flags[d[1]] = d[2] ?? "1"; }
  const made = new Map(modules.map((m) => [m, written(m, modules)])), at = (m, p) => { const k = flat(p).toLowerCase(), f = made.get(m).out.get(k) || m.files.get(k); return f && { path: `${m.dir || m.name}/${f.path}`, text: f.text, mod: m, rel: f.path }; };
  const known = new Map(), cxx = new Cxx(), units = [];
  const dirsOf = (m) => { const l = [[m, "include"], [m, "codebuild"], [m, "codebuildexport"]]; for (const id of [...m.needs, ...m.likes]) { const o = modules.find((x) => x !== m && x.id === id); if (o) l.push([o, "include"], [o, "codebuildexport"]); } for (const o of made.get(m).includes) l.push([o, "include"]); return l; };
  let dirs = []; const find = (name, from, quoted) => {
    if (quoted) { const f = known.get(from); if (f) { const r = at(f.mod, `${dirOf(f.rel)}/${name}`); if (r) { known.set(r.path, r); return r; } } const near = base.near?.(name, from); if (near) return near; }
    const b = base.find(name); if (b) return b; for (const [m, d] of dirs) { const r = at(m, `${d}/${name}`); if (r) { known.set(r.path, r); return r; } } return null;
  };
  const now = new Date().toString().split(" "), day = `${now[1]} ${now[2].replace(/^0/, " ")} ${now[3]}`, time = now[4], pre = new Pre(find, { __MWERKS__: "1", __cplusplus: "199711L", GEKKO: "1", MTX_USE_PS: "1", __DATE__: `"${day}"`, __TIME__: `"${time}"`, [`SB4${region}`]: "1", SB4: "1", ...flags, ...defines });
  cxx.unit(lex(BUILT_IN, "compiler.h"), "compiler.h");
  for (const m of modules) {
    if (!worksWith(m, region)) { cxx.note(`This module is not for the region ${region}`, { file: m.name, line: 1 }); continue; } dirs = dirsOf(m); const list = new Map(); for (const f of [...m.files.values(), ...made.get(m).out.values()]) if (/^(source|codebuild)\/.*\.cpp$/i.test(f.path)) list.set(f.path.toLowerCase(), f.path);
    for (const p of [...list.values()].sort()) { const f = at(m, p); if (idle(m, f)) continue; known.set(f.path, f); try { cxx.unit(pre.unit(f.path, f.text), f.path); units.push({ module: m, path: f.path, rel: f.rel }); } catch (e) { if (!e.at && !/CxxError/.test(e.constructor.name)) throw e; cxx.note(e.message, e.at || { file: f.path, line: 1 }); } }
    // What makes its objects is named in the data: some headers are only mentioned there.
    const rows = chosen.includes(m) ? [...NATIVE_DATA].flatMap((k) => dataOf(m)[k] || []) : []; if (rows.length) { const path = `${m.dir || m.name}/ModuleInfo.cpp`; known.set(path, { path, mod: m, rel: "ModuleInfo.cpp" }); try { cxx.unit(pre.unit(path, [...(rows.some((r) => /\bNameObjFactory::/.test(r.Function)) ? ["Game/NameObj/NameObjFactory.h"] : []), ...new Set(rows.map((r) => r.Include).filter((x) => typeof x === "string" && x))].map((h) => `#include "${h}"\n`).join("")), path); } catch (e) { if (!e.at && !/CxxError/.test(e.constructor.name)) throw e; cxx.note(e.message, e.at || { file: path, line: 1 }); } }
    for (const f of m.files.values()) if (/^source\/.*\.s$/i.test(f.path)) cxx.note("A file of assembly (.s) is not read", { file: `${m.dir || m.name}/${f.path}`, line: 1 });
  }
  return { cxx, units, modules, missing: pre.missing, ownerOf: (path) => known.get(path)?.mod || null };
}

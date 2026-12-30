// Writes the C++ of the scripts: the bytecode of each one, and the functions of the game they use.
import { LIBS, GLOBALS, VECTOR, NATIVE, EVENTS, MOD_EVENTS, gameNative, takes } from "./api.js";
import { gameCall, gameFunctionNames } from "./gamecalls.js";
import { OP, WIDE } from "./code.js";
const SIGN = { num: "n", str: "s", bool: "b", vec: "v", tab: "t", func: "f", obj: "o", thread: "h", word: "w", any: "a", spot: "p", code: "c" };
const KIND = { wait: "WAITS", stop: "STOPS", pcall: "PCALL", xpcall: "XPCALL", resume: "RESUME", yield: "YIELD", spawn: "SPAWN", require: "REQUIRE", pairs: "PAIRS", tostring: "TOSTRING" };
/** Bytes of a text between quotes. Three digits for each strange one, so that what follows cannot join it. */
export const quoted = (s) => `"${s.replace(/[\\"?]|[^\x20-\x7e]/g, (c) => (c === "?" ? "?" : c === "\\" || c === '"' ? `\\${c}` : `\\${c.charCodeAt(0).toString(8).padStart(3, "0")}`)).replace(/\?\?/g, '?""?')}"`;
const real = (x) => { if (x === Infinity) return "1e400"; const s = String(x); return /[.e]/.test(s) ? s : `${s}.0`; }, single = (x) => `${real(+x.toPrecision(9))}f`;
const named = (key) => (key.startsWith("MR.") ? gameNative(key) : NATIVE(key));

/** The functions of the game the scripts can reach: those they name, and those a value could turn out to have. */
export function nativesOf(programs) {
  const keys = new Set(["next"]); for (const p of programs) for (const k of p.natives) keys.add(k);
  const texts = new Set(programs.flatMap((p) => p.consts.filter((c) => typeof c === "string"))), has = Object.hasOwn;
  const add = (table, head) => { for (const t of texts) if (has(table, t)) { keys.add(head + t); if (table[t].put) keys.add(`${head}${t}=`); } };
  add(LIBS.self, "self."); add(LIBS.string, "string."); add(VECTOR, ":"); if (texts.has("") || texts.has("_G")) add(GLOBALS, ""); for (const lib of Object.keys(LIBS)) if (texts.has(lib)) add(LIBS[lib], `${lib}.`);
  return [...keys].sort();
}

const value = (i, type, how = "") => how === "i" ? `lua::whole(a[${i}])` : how === "k" ? `m.keep(a[${i}])` : how === "w" ? `m.wide(a[${i}])` : { num: `(f32)a[${i}].n`, str: `a[${i}].s->text`, bool: `lua::truth(a[${i}])`, vec: `lua::toVec(a[${i}])`, obj: `lua::actor(a[${i}])` }[type] || `a[${i}]`;
const result = (r, e) => { const k = r.replace("?", ""); return { num: `lua::number((f64)(${e}))`, bool: `lua::boolean(${e})`, str: `m.string(${e})`, vec: `lua::fromVec(${e})`, obj: `lua::object(${e})` }[k] || e; };
function stub(name, key, x) {
  const put = key.endsWith("="), first = key.startsWith("self.") ? 1 : 0, spec = put ? [{ type: x.t }] : takes(x.a), text = put ? x.put : x.cpp, word = spec.findIndex((p) => p.type === "word");
  const fill = (s, said) => s.replace(/\$([0-9M])([ikw]?)(?![0-9A-Za-z_])/g, (all, d, how) => (d === "M" ? `m${how}` : d === "0" ? `lua::actor(a[0])${how}` : +d - 1 === word && said !== undefined ? said : value(+d - 1 + first, spec[d - 1]?.type, how)));
  const finish = (s) => { const parts = s.split("; "), last = parts.pop(), r = put ? "" : x.t || x.r || ""; return [...parts.map((p) => `${p};`), ...(r ? [`a[0] = ${result(r, last)};`, "return 1;"] : [`${last};`, "return 0;"])]; };
  const l = [`\ts32 ${name}(lua::Vm& m, lua::Value* a, s32 n) {`];
  if (word >= 0 && x.words) { l.push(`\t\tswitch ((s32)a[${word + first}].n) {`); spec[word].words.forEach((w, i) => { l.push(`\t\tcase ${i}: // ${w}`, ...finish(fill(text, fill(x.words[w]))).map((s) => `\t\t\t${s}`)); }); l.push("\t\t}", "\t\treturn 0;"); } else l.push(...finish(fill(text)).map((s) => `\t\t${s}`));
  return [...l, "\t}"];
}
function gameStub(name, key, x) {
  const kinds = { n: "num", b: "bool", v: "vec", o: "obj" }, c = gameCall(x.title.slice(3), x.game, (i, code) => (code === "i" ? value(i, "num", "i") : code === "s" ? value(i, "str", "k") : code === "w" ? value(i, "str", "w") : code === "p" ? `lua::Maybe(a[${i}])` : code === "h" ? `lua::sensor(a[${i}])` : code === "y" ? `lua::screen(a[${i}])` : value(i, kinds[code])));
  const from = { n: (e) => `lua::number((f64)${e})`, i: (e) => `lua::number((f64)${e})`, b: (e) => `lua::boolean(${e})`, s: (e) => `m.string(${e})`, w: (e) => `m.narrow(${e})`, v: (e) => `lua::fromVec(${e})`, P: (e) => `lua::fromVec(${e})`, o: (e) => `lua::object(${e})`, h: (e) => `lua::object(${e}, lua::SENSOR)`, y: (e) => `lua::object(${e}, lua::SCREEN)`, V: (e) => `lua::fromVec(${e}.v)`, X: (e) => `lua::fromVec(${e}.v)`, N: (e) => `lua::number((f64)${e}.v)`, Y: (e) => `lua::number((f64)${e}.v)`, I: (e) => `lua::number((f64)${e}.v)`, Z: (e) => `lua::number((f64)${e}.v)`, B: (e) => `lua::boolean(${e}.v)`, W: (e) => `lua::boolean(${e}.v)` };
  const l = [`\ts32 ${name}(lua::Vm& m, lua::Value* a, s32 n) {`, ...c.before.map((s) => `\t\t${s}`)]; let at = 0;
  if (x.game.result === "-") l.push(`\t\t${c.call};`); else { l.push(`\t\ta[0] = ${from[x.game.result](c.call)};`); at = 1; } c.back.forEach(([v, code]) => l.push(`\t\ta[${at++}] = ${from[code](v)};`)); return [...l, `\t\treturn ${at};`, "\t}"];
}
/** Headers Syati does not include by itself. */
const HEADERS = { appearAirBubble: "MapObj/AirBubbleHolder", crossToPolar: "Camera/CameraCalc", polarToCross: "Camera/CameraCalc", polarToCrossDegree: "Camera/CameraCalc", drawSpiderThreadBloom: "MapObj/SpiderThread", appearClipAreaDrop: "MapObj/ClipAreaDropHolder", createClipAreaDropHolder: "MapObj/ClipAreaDropHolder", getDeadClipAreaDrop: "MapObj/ClipAreaDropHolder", killClipAreaDrop: "MapObj/ClipAreaDropHolder", RaceManagerFunction: "Map/RaceManager", WaterAreaFunction: "Map/WaterAreaHolder", OnimasuFunction: "Enemy/Onimasu", BigFanFunction: "MapObj/BigFan" };
const signs = (list) => list.filter((p) => !p.rest).map((p) => (p.def !== undefined ? SIGN[p.type].toUpperCase() : SIGN[p.type])).join("");

/** What the scripts of the mod need the game to call. "main" and the rest are the same in every region. None of these places is changed by Galaxy Level Engine. */
const MOD_HOOKS = ["", "\t// The start of the game, when it is ready, each frame, the last moment for its cameras, and the start of a level.", "\tkmCall(&main + 0xE4, lua::startGame);", "\tkmBranch(&initAfterStationedResourceLoaded__18GameSystemFunctionFv + 0x4, lua::readyGame);", "\tkmCall(&frameLoop__10GameSystemFv + 0x30, lua::updateGame);", "\tkmCall(&completeCameraParameters__2MRFv + 0x10, lua::closeCameras);", "\tkmWritePointer(&__vt__9GameScene + 0x10, lua::startLevel);"], MOD_SYMBOLS = ["main", "initAfterStationedResourceLoaded__18GameSystemFunctionFv", "frameLoop__10GameSystemFv", "completeCameraParameters__2MRFv", "__vt__9GameScene"];
/** Every function the scripts could ask for. */
export function allNatives() {
  const keys = new Set(["next"]), add = (table, head) => { for (const [k, x] of Object.entries(table)) { keys.add(head + k); if (x.put) keys.add(`${head}${k}=`); } };
  for (const lib of Object.keys(LIBS)) add(LIBS[lib], `${lib}.`); add(VECTOR, ":"); add(GLOBALS, ""); for (const n of gameFunctionNames()) for (let i = 0; gameNative(`MR.${n}#${i}`); i++) keys.add(`MR.${n}#${i}`);
  return [...keys].sort();
}
/** What the machine has to know about one function. own: it is in LuaLib.cpp or LuaObject.cpp under that name. body(name): the lines of C++ that make the call, or null. */
export function nativeOf(key) {
  const x = named(key), put = key.endsWith("="); if (!x) throw new Error(`No native ${key}`); const own = x.fn && !put ? x.fn : null, h = !own && x.game && (HEADERS[x.game.space] || HEADERS[x.title.slice(3)]);
  return { key, own, header: h || null, body: own ? null : x.game ? (name) => gameStub(name, key, x) : (put ? x.put : x.cpp) ? (name) => stub(name, key, x) : null,
    signs: put ? (x.t === "bool" ? "B" : SIGN[x.t]) : signs(takes(x.a)), spec: put ? `value:${x.t}${x.t === "bool" ? "=" : ""}` : (x.a || "").replace(/(, )?\.\.\.$/, ""), kind: put ? "NORMAL" : KIND[x.kind || (x.wait ? "wait" : "")] || "NORMAL", prop: !put && !!x.t };
}
/** source/LuaNatives.cpp. modules: [{ name, program }] that can be required. mods: names of
 *  the scripts with mod {}. leads: how many functions of the scripts the game may get to call. room: bytes for the scripts of the mod. */
export function nativesFile(keys, modules = [], { mods = [], leads = 0, room = 0 } = {}) {
  const own = new Set(), body = [], rows = [], more = new Set();
  keys.forEach((key, i) => {
    const f = nativeOf(key); let fn = "NULL"; if (f.own) { fn = `lua::${f.own}`; own.add(f.own); } else if (f.body) { fn = `call${i}`; body.push(...f.body(fn), ""); if (f.header) more.add(`#include "Game/${f.header}.h"`); }
    rows.push(`\t\t{ ${quoted(key)}, ${fn}, ${quoted(f.signs)}, ${quoted(f.spec)}, ${f.kind}, ${f.prop} },`);
  });
  if (mods.length) body.push(...MOD_HOOKS, "");
  return ['#include "LuaObject.h"', ...more, ...(mods.length ? ["", ...MOD_SYMBOLS.map((s) => `extern kmSymbol ${s};`)] : []), "", "// What the scripts of this mod use of the game. Written again on every build.", "namespace lua {", ...[...own].map((f) => `\ts32 ${f}(Vm& m, Value* a, s32 n);`), ...modules.map((m) => `\textern const Program cProgram${m.name};`), ...mods.map((n) => `\textern const Mod cMod${n};`), "}", "", ...(body.length ? ["namespace {", ...body.slice(0, -1), "}", ""] : []),
    "namespace lua {", "\tconst Native cNatives[] = {", ...rows, "\t};", `\tconst s32 cNativeCount = ${rows.length};`, "", "\tconst Module cModules[] = {", ...(modules.length ? modules.map((m) => `\t\t{ ${quoted(m.name)}, &cProgram${m.name}, 0 },`) : ["\t\t{ NULL, NULL, 0 },"]), "\t};", `\tconst s32 cModuleCount = ${modules.length};`, "", `\tLead cLeads[${Math.max(1, leads)}];`, `\tconst s32 cLeadCount = ${leads};`, "", "\t// The scripts that are there from the start of the game.", "\tconst Mod* const cMods[] = {", ...(mods.length ? mods.map((n) => `\t\t&cMod${n},`) : ["\t\tNULL,"]), "\t};", `\tconst s32 cModCount = ${mods.length};`, `\tconst u32 cModRoom = 0x${room.toString(16).toUpperCase()};`, "", "\t// The editor writes instructions of the console for the scripts when it makes the code of the mod by itself. Here there are none.", '\textern "C" s32 cQuick(Vm& m, Thread* t, const bool* pDone) { return OK; }', "}", ""].join("\n");
}

/** source/<Name>.cpp: the bytecode, under each line of the script it comes from. keys: the order in LuaNatives.cpp. as: "object", "mod" or "module". */
export function programFile(program, keys, text = "", uses = [], as = "object") {
  const object = as === "object";
  const at = new Map(keys.map((k, i) => [k, i])), src = text.split(/\r\n?|\n/), l = ['#include "LuaObject.h"', "", `// ${program.name}.lua, as the machine in LuaVm.cpp runs it. Written by the editor: change the script, not this file.`, "namespace {"], ids = new Set();
  const names = program.protos.map((p, i) => { let id = `${p.name.replace(/\W/g, "").replace(/^(\d|$)/, "f$1")}`; id = id[0].toUpperCase() + id.slice(1); if (ids.has(id)) id += i; ids.add(id); return id; });
  program.protos.forEach((p, i) => {
    const words = [], lines = []; let line = 0, row = null; const flush = () => { if (row?.length) words.push(`\t\t${row.join(" ")}`); row = []; };
    for (let k = 0; k < p.code.length; k++) {
      if (p.lines[k] !== line) { flush(); line = p.lines[k]; const s = (src[line - 1] || "").trim().replace(/[^\x20-\x7e]/g, "?").replace(/\\+$/, "").replace(/\?\?/g, "? ?"); words.push(`\t\t// ${line}: ${s.slice(0, 110)}`); }
      const w = p.code[k], o = w & 255; row.push(`0x${(w >>> 0).toString(16).toUpperCase().padStart(8, "0")},`); if (WIDE.has(o)) { const x = p.code[++k]; row.push(`${o === OP.NCALL ? at.get(program.natives[x]) : `0x${(x >>> 0).toString(16).toUpperCase().padStart(8, "0")}`},`); } if (row.length >= 10) flush();
    }
    flush(); for (let k = 0; k < p.lines.length; k += 24) lines.push(`\t\t${p.lines.slice(k, k + 24).join(", ")},`);
    l.push(`\tconst u32 c${names[i]}[] = {`, ...words, "\t};", `\tconst u16 c${names[i]}Lines[] = {`, ...lines, "\t};"); if (p.ups.length) l.push(`\tconst s16 c${names[i]}Ups[] = { ${p.ups.map((u) => (u.from === "slot" ? u.at : u.from === "self" ? -1 : -2 - u.at)).join(", ")} };`); l.push("");
  });
  l.push("\tconst lua::Proto cProtos[] = {", ...program.protos.map((p, i) => `\t\t{ ${quoted(p.name)}, c${names[i]}, c${names[i]}Lines, ${p.ups.length ? `c${names[i]}Ups` : "NULL"}, ${p.ups.length}, ${p.max}, ${p.params}, ${p.dots ? 1 : 0}, NULL },`), "\t};", "");
  const numbers = [], places = [], rows = program.consts.map((c) => { if (typeof c === "string") return `\t\t{ ${c.length}, ${quoted(c)} },`; if (typeof c === "number") { numbers.push(c); return `\t\t{ -1, &cNumbers[${numbers.length - 1}] },`; } places.push(c); return `\t\t{ -2, &cPlaces[${(places.length - 1) * 3}] },`; });
  if (numbers.length) l.push("\tconst f64 cNumbers[] = {", ...numbers.map((x) => `\t\t${real(x)},`), "\t};"); if (places.length) l.push("\tconst f32 cPlaces[] = {", ...places.map((p) => `\t\t${p.map(single).join(", ")},`), "\t};");
  l.push("\tconst lua::Const cConsts[] = {", ...(rows.length ? rows : ['\t\t{ 0, "" },']), "\t};", "\tconst lua::Global cGlobals[] = {", ...(program.globals.length ? program.globals.map(([n, s]) => `\t\t{ ${quoted(n)}, ${s} },`) : ["\t\t{ NULL, 0 },"]), "\t};");
  if (object && program.args.length) l.push("\tconst lua::Arg cArgs[] = {", ...program.args.map((a) => `\t\t{ ${quoted(a.name)}, ${typeof a.value === "boolean"}, ${real(+a.value)} },`), "\t};");
  l.push("}", "", "namespace lua {", `\textern const Program cProgram${program.name};`, `\tconst Program cProgram${program.name} = { ${quoted(program.name)}, cProtos, cConsts, ${program.consts.length}, ${program.slots}, cGlobals, ${program.globals.length} };`);
  if (object) {
    const o = program.options, u = new Set(uses), f = (x) => single(Number(x) || 0);
    l.push("", `\textern const Script cScript${program.name};`, `\tconst Script cScript${program.name} = {`, `\t\t${quoted(program.name)}, &cProgram${program.name},`, `\t\t${quoted(o.model)}, ${quoted(o.animation)}, ${quoted(o.effects)}, ${quoted(o.talk)},`, `\t\t${o.solid}, ${o.falls}, ${o.bumps}, ${o.appears}, // solid, falls, bumps, appears`, `\t\t${f(o.touch)}, ${f(o.touchHeight)}, ${f(o.size)}, ${f(o.shadow)}, ${f(o.distance)}, // touch, touchHeight, size, shadow, distance`,
      `\t\t${program.args.length ? "cArgs" : "NULL"}, ${program.args.length},`, `\t\t{ ${Object.keys(EVENTS).map((e) => program.events[e] ?? -1).join(", ")} }, // where its events are`, `\t\t${[...u].map((x) => `USES_${x.replace(/\W/g, "_").toUpperCase()}`).join(" | ") || "0"}`, "\t};");
  }
  if (as === "mod") l.push("", `\textern const Mod cMod${program.name};`, `\tconst Mod cMod${program.name} = { ${quoted(program.name)}, &cProgram${program.name}, { ${Object.keys(MOD_EVENTS).map((e) => program.events[e] ?? -1).join(", ")} } };`);
  return [...l, "}", ""].join("\n");
}

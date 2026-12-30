// Prepares the machine that runs the Lua scripts in the game: compiles web/js/lua/cpp and every function of
// the game a script can call, and keeps the pieces in web/lua-machine.bin. The editor puts them together with
// the scripts of a mod by itself (web/js/lua/link.js), so that nobody else needs a compiler. Needed again
// only after a change of the C++ or of the lists of functions:
//   bun run scripts/build-lua-machine.ts <zig.exe, or clang++> <Syati folder>
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { tmpdir } from "node:os";
import { deflateSync } from "fflate";
import { allNatives, nativeOf } from "../web/js/lua/cpp.js";
import { machineSource } from "./lua-machine-source.ts";

const [compiler, syati] = process.argv.slice(2), root = join(import.meta.dir, ".."), source = join(root, "web/js/lua/cpp"), REGIONS = ["SB4E", "SB4P", "SB4J", "SB4K", "SB4W"];
if (!compiler || !syati || !existsSync(join(syati, "symbols"))) { console.error("bun run scripts/build-lua-machine.ts <zig.exe, or clang++> <Syati folder>"); process.exit(1); }
const work = mkdtempSync(join(tmpdir(), "lua-machine-")), include = join(work, "include");
process.on("exit", () => rmSync(work, { recursive: true, force: true }));

// ---- Syati's headers are written for CodeWarrior. What clang does differently: the first slots of the
// tables of virtual functions, destructors in them, assembly.
function forClang(t: string) {
  t = t.replace(/(__asm|\basm)\s*\{[^}]*\}/g, "").replace(/virtual\s+(inline\s+)?~\w+\s*\(\s*(void)?\s*\)\s*(;|(\{[^}]*\})\s*;?)/g, (_a, _b, _c, end) => (end === ";" ? "virtual void dt_(int);" : "virtual void dt_(int) {}"));
  let out = "", i = 0; for (const m of t.matchAll(/\b(class|struct)\s+(\w+)\s*\{/g)) { // a class without a base has two slots before its first function
    if (m.index! < i) continue; const from = m.index! + m[0].length; let depth = 1, j = from; while (depth && j < t.length) { if (t[j] === "{") depth++; else if (t[j] === "}") depth--; j++; }
    const body = t.slice(from, j), v = body.search(/\bvirtual\b/); if (v >= 0) { out += t.slice(i, from) + body.slice(0, v) + "virtual void v0_() {} virtual void v1_() {} " + body.slice(v); i = j; }
  }
  return out + t.slice(i);
}
const latin = (path: string) => new TextDecoder("latin1").decode(readFileSync(path)), put = (path: string, text: string) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, Buffer.from(text, "latin1")); };
for (const f of readdirSync(join(syati, "include"), { recursive: true }) as string[]) { const p = join(syati, "include", f); if (statSync(p).isFile()) put(join(include, f), /\.h$/.test(f) ? forClang(latin(p)) : latin(p)); }

// ---- The names of the functions of the game, from the form of clang to the one of CodeWarrior
const BASE: Record<string, string> = { w: "w", f: "f", l: "l", m: "Ul", i: "i", j: "Ui", b: "b", c: "c", h: "Uc", s: "s", t: "Us", v: "v", d: "d", z: "e" }, OPS: Record<string, string> = { nw: "__nw", dl: "__dl", aS: "__as", na: "__nwa", da: "__dla" };
class Name {
  i = 0; sub: (string | string[])[] = []; constructor(public t: string) {}
  word() { const m = /^\d+/.exec(this.t.slice(this.i))!, n = +m[0]; this.i += m[0].length; const r = this.t.slice(this.i, this.i + n); this.i += n; return r; }
  scope(p: string[]) { return p.length === 1 ? `${p[0].length}${p[0]}` : `Q${p.length}${p.map((x) => `${x.length}${x}`).join("")}`; }
  nested(): [string[], boolean] {
    this.i++; let constant = false, p: string[] = []; while (this.t[this.i] === "K") { constant = true; this.i++; }
    while (this.t[this.i] !== "E") {
      const c = this.t[this.i];
      if (c === "S") p = [...(this.ref() as string[])]; else if (c === "I") { this.i++; const a: string[] = []; while (this.t[this.i] !== "E") a.push(this.type()); this.i++; p[p.length - 1] += `<${a.join(",")}>`; this.sub.push([...p]); }
      else if (c === "C" || c === "D") { p.push(c === "C" ? "__ct" : "__dt"); this.i += 2; } else if (/\d/.test(c)) { p.push(this.word()); this.sub.push([...p]); } else { const op = this.t.slice(this.i, this.i + 2); this.i += 2; p.push(OPS[op] || op); }
    }
    this.i++; return [p, constant];
  }
  ref() { const e = this.t.indexOf("_", this.i), k = this.t.slice(this.i + 1, e); this.i = e + 1; return this.sub[k ? parseInt(k, 36) + 1 : 0]; }
  type(): string {
    const c = this.t[this.i]; if (c === "P" || c === "R" || c === "K") { this.i++; const r = (c === "K" ? "C" : c) + this.type(); this.sub.push(r); return r; } if (c === "N") return this.scope(this.nested()[0]);
    if (c === "S") { const r = this.ref(); return typeof r === "string" ? r : this.scope(r); } if (/\d/.test(c)) { const n = this.word(); this.sub.push([n]); return this.scope([n]); }
    if (c === "A") { const m = /^A(\d+)_/.exec(this.t.slice(this.i))!; this.i += m[0].length; return `A${m[1]}_${this.type()}`; } this.i++; if (!(c in BASE)) throw new Error(c); return BASE[c];
  }
  run() {
    this.i = 2; let p: string[], constant = false; if (this.t[2] === "N") { [p, constant] = this.nested(); if (!p.at(-1)!.startsWith("__")) this.sub = this.sub.filter((x) => typeof x === "string" || x.join("\0") !== p.join("\0")); } else if (/\d/.test(this.t[2])) p = [this.word()]; else { const op = this.t.slice(2, 4); this.i = 4; p = [OPS[op] || op]; }
    const around = p.slice(0, -1), q = around.length ? this.scope(around) : "", last = p.at(-1)!; if (this.i >= this.t.length) return around.length ? `${last}__${q}` : last; let a = ""; while (this.i < this.t.length) a += this.type(); return `${last}__${q}${constant ? "C" : ""}F${a}`;
  }
}
const inGame = (name: string) => { if (!name.startsWith("_Z") || name.startsWith("_ZT")) return name; try { return new Name(name.replace(/^(_ZN\d+[A-Za-z]+?)L(\d)/, "$1$2")).run().replace(/^dt___(.*)Fi$/, "__dt__$1Fv"); } catch { return "?"; } };

// ---- Compiling
const keys = allNatives(), natives = keys.map((k) => nativeOf(k)), number = new Map(keys.map((k, i) => [k, i]));
const code: Record<string, string> = Object.fromEntries(readdirSync(source).map((f) => [f, latin(join(source, f)).replaceAll("\r\n", "\n")]));
for (const f in code) code[f] = code[f].replace("virtual ~Guard();", "virtual void dt_(int);").replace("Guard::~Guard()", "void Guard::dt_(int)").replace(/(\t\t\tlevelOver\(gWorld->mVm\);\n\t\t\tgWorld = NULL;\n\t\t\}\n)/, "$1\t\tJKRDisposer::dt_(0);\n");
if (!Object.values(code).some((t) => t.includes("JKRDisposer::dt_"))) throw new Error("The end of a level is not where it was");
const headers = [...new Set(natives.map((n) => n.header).filter(Boolean))].map((h) => `#include "Game/${h}.h"`), bodies = natives.flatMap((n, i) => (n.body ? [...n.body(`native${i}`), ""] : []));
code["LuaNatives.cpp"] = ['#include "LuaObject.h"', ...headers, "", 'extern "C" {', ...bodies, "}", ""].join("\n");
for (const [f, t] of Object.entries(code)) put(join(work, f), t);
const zig = /zig(\.exe)?$/i.test(compiler), FLAGS = ["-target", "powerpc-freestanding-eabi", "-mcpu=750", "-c", "-Os", "-w", "-ferror-limit=40", "-std=c++03", "-fno-builtin", "-fno-exceptions", "-fno-rtti", "-fno-asynchronous-unwind-tables", "-fshort-wchar", "-fms-extensions", "-fms-compatibility", "-fdelayed-template-parsing", "-fno-pic", "-ffunction-sections", "-fdata-sections", "-DSYATICLANGD", "-DSB4E", "-I", include, "-I", work];
const objects = await Promise.all(Object.keys(code).filter((f) => f.endsWith(".cpp")).map(async (f) => {
  const out = join(work, `${f}.o`), p = Bun.spawn([compiler, ...(zig ? ["c++"] : []), ...FLAGS, join(work, f), "-o", out], { stdout: "ignore", stderr: "pipe" }), said = await new Response(p.stderr).text(); if (await p.exited) throw new Error(`${f}\n${said.slice(0, 6000)}`); console.log(f, statSync(out).size); return { name: f, bytes: new Uint8Array(readFileSync(out)) };
}));

// ---- Taking the objects apart: every function and every text is a piece of its own
interface Piece { kind: number; size: number; align: number; data: Uint8Array | null; links: [number, number, string | number, number][] }
const TEXT = 0, DATA = 1, EMPTY = 2, pieces: Piece[] = [], known = new Map<string, { piece: number; at: number; weak: boolean }>(), same = new Map<string, number>(), RELOCATIONS = [1, 4, 5, 6, 10];
const textAt = (b: Uint8Array, at: number) => { let e = at; while (b[e]) e++; return new TextDecoder("latin1").decode(b.subarray(at, e)); };
for (const o of objects) {
  const b = o.bytes, d = new DataView(b.buffer, b.byteOffset, b.length), at = d.getUint32(32), wide = d.getUint16(46), count = d.getUint16(48), names = d.getUint16(50), S = Array.from({ length: count }, (_, i) => Array.from({ length: 10 }, (_, k) => d.getUint32(at + i * wide + k * 4))), nameOf = (i: number) => textAt(b, S[names][4] + S[i][0]);
  const where = new Map<number, (off: number) => [number, number]>();
  S.forEach((s, i) => {
    if (!(s[2] & 2) || !s[5]) return; const name = nameOf(i), bytes = b.subarray(s[4], s[4] + s[5]); if (/^\.(ctors|init_array|kamek|eh_frame)/.test(name)) throw new Error(`${o.name} has ${name}`);
    if (s[2] & 0x10) { // texts or numbers that are kept once
      const cuts = [0]; if (s[2] & 0x20) { const w = s[9]; for (let k = 0; k < bytes.length; k += w) if (bytes.subarray(k, k + w).every((x) => !x) && k + w < bytes.length) cuts.push(k + w); } else for (let k = s[9]; k < bytes.length; k += s[9]) cuts.push(k);
      const ids = cuts.map((c, k) => { const part = bytes.slice(c, cuts[k + 1] ?? bytes.length), key = `${s[8]}:${Buffer.from(part).toString("latin1")}`; if (!same.has(key)) { same.set(key, pieces.length); pieces.push({ kind: DATA, size: part.length, align: s[8], data: part, links: [] }); } return same.get(key)!; });
      where.set(i, (off) => { let k = cuts.length - 1; while (cuts[k] > off) k--; return [ids[k], off - cuts[k]]; }); return;
    }
    const id = pieces.length; pieces.push({ kind: s[1] === 8 ? EMPTY : name.startsWith(".text") ? TEXT : DATA, size: s[5], align: Math.max(4, s[8]), data: s[1] === 8 ? null : bytes.slice(), links: [] }); where.set(i, (off) => [id, off]);
  });
  const tab = S.find((s) => s[1] === 2)!, strings = S[tab[6]][4], symbols = Array.from({ length: tab[5] / 16 }, (_, k) => { const a = tab[4] + k * 16; return { name: textAt(b, strings + d.getUint32(a)), value: d.getUint32(a + 4), bind: b[a + 12] >> 4, section: d.getUint16(a + 14) }; });
  for (const s of symbols) { if (!s.bind || !where.has(s.section)) continue; const [piece, off] = where.get(s.section)!(s.value), old = known.get(s.name); if (old && !old.weak && s.bind === 1 && !/^(GXWGFifo|__\w+)$/.test(s.name)) throw new Error(`${s.name} is there twice`); if (!old || (old.weak && s.bind === 1)) known.set(s.name, { piece, at: off, weak: s.bind === 2 }); }
  for (const s of S.filter((x) => x[1] === 4)) { const to = where.get(s[7]); if (!to) continue; const [piece] = to(0); for (let k = 0; k < s[5]; k += 12) {
    const off = d.getUint32(s[4] + k), info = d.getUint32(s[4] + k + 4), add = d.getInt32(s[4] + k + 8), type = info & 255, sym = symbols[info >>> 8]; if (!RELOCATIONS.includes(type)) throw new Error(`${o.name}: relocation ${type} to ${sym.name}`);
    if (sym.section && where.has(sym.section) && !sym.bind) { const [p, at] = where.get(sym.section)!(sym.value + add); pieces[piece].links.push([off, type, p, at]); } else pieces[piece].links.push([off, type, sym.name, add]);
  } }
}

// ---- Names: here, in the game, or written by the editor
const lists = Object.fromEntries(REGIONS.map((r) => [r, new Map(readFileSync(join(syati, "symbols", `${r}.txt`), "utf8").split(/\r?\n/).map((l) => /^(\S+)\s*=\s*(0x[\da-f]+)/i.exec(l)).filter(Boolean).map((m) => [m![1], Number(m![2])]))])), WRITTEN = /^(cCodePath|cQuick|cMakers|cMakerCount|cCopies|cCopyCount|_ZN3luaL?\d+(cNatives|cNativeCount|cModules|cModuleCount|cSymbols|cLeads|cLeadCount|cMods|cModCount|cModRoom)E)$/;
const outside: string[] = [], index = new Map<string, number>(), bad = new Map<string, string>();
const outsideOf = (n: string) => { if (!index.has(n)) { index.set(n, outside.length); outside.push(n); } return -1 - index.get(n)!; };
const resolved = pieces.map((p) => p.links.map(([off, type, to, add]) => {
  if (typeof to === "number") return [off, type, to, add]; const k = known.get(to); if (k) return [off, type, k.piece, k.at + add]; if (WRITTEN.test(to)) return [off, type, outsideOf(to.replace(/^_ZN3luaL?\d+(\w+)E$/, "$1")), add];
  const g = inGame(to); if (!REGIONS.every((r) => lists[r].has(g))) { bad.set(to, g); return [off, type, null, 0]; } return [off, type, outsideOf(g), add];
}));
// What needs something the game does not have cannot be used.
const broken = new Set<number>(); resolved.forEach((l, i) => { if (l.some((x) => x[2] === null)) broken.add(i); }); for (let more = true; more;) { more = false; resolved.forEach((l, i) => { if (!broken.has(i) && l.some((x) => (x[2] as number) >= 0 && broken.has(x[2] as number))) { broken.add(i); more = true; } }); }
const symbolOf = (n: string) => { const k = known.get(n); return k && !broken.has(k.piece) ? [k.piece, k.at] : null; }, own = (fn: string) => symbolOf([...known.keys()].find((k) => k.startsWith(`_ZN3lua${fn.length}${fn}ERNS_2VmEPNS_5ValueE`)) || "");
const functions: Record<string, number[] | null> = {}, lost: string[] = []; for (const n of natives) { const at = n.own ? own(n.own) : n.body ? symbolOf(`native${number.get(n.key)}`) : null; if (!at && (n.own || n.body)) lost.push(n.key); else functions[n.key] = at; }
const entries: Record<string, number[]> = {}; for (const [name, sym] of [["loadCode"], ["roomLeft"], ["isKnownObject"], ["creatorOfObject"], ["createScript"], ["createBuilt"], ["createCopy"], ["initCopyModel"], ["tryScript"], ...["Step", "Enter", "Native", "Leave", "Each", "Math", "Get", "Give", "Method", "Join", "Function", "Cell", "Keep", "KeepAt", "Table"].map((n) => [`quick${n}`]), ...["startGame", "readyGame", "updateGame", "closeCameras", "startLevel"].map((n) => [n, `_ZN3lua${n.length}${n}EPv`])]) { const at = symbolOf(sym || name); if (!at) throw new Error(`${name} is missing: ${[...bad].slice(0, 20).map((x) => x.join(" → ")).join("\n")}`); entries[name] = at; }

// ---- Only what can be reached is kept
const map = new Map<number, number>(), order: number[] = [], reach = (i: number) => { const l = [i]; while (l.length) { const p = l.pop()!; if (map.has(p)) continue; map.set(p, order.length); order.push(p); for (const x of resolved[p]) if ((x[2] as number) >= 0) l.push(x[2] as number); } };
for (const at of [...Object.values(entries), ...Object.values(functions)]) if (at) { reach(at[0]); at[0] = map.get(at[0])!; }
const blobs: Uint8Array[] = []; let size = 0; const table = order.map((i) => { const p = pieces[i]; if (p.data) { blobs.push(p.data); size += p.data.length; } return [p.kind, p.size, p.align, resolved[i].flatMap(([off, type, to, add]) => [off, type, (to as number) >= 0 ? map.get(to as number)! : to, add])]; });
const used = new Set(table.flatMap((t) => (t[3] as number[]).filter((_, k) => k % 4 === 2 && (t[3] as number[])[k] < 0).map((x) => -1 - x))), names = outside.map((n, i) => (used.has(i) ? n : ""));
const head = Buffer.from(JSON.stringify({ version: 1, source: machineSource(), pieces: table, names, addresses: Object.fromEntries(REGIONS.map((r) => [r, names.map((n) => lists[r].get(n) || 0)])), functions, entries, uses: Object.fromEntries([.../USES_(\w+) = (\w+)/g[Symbol.matchAll](code["LuaObject.h"])].map((m) => [m[1], Number(m[2])])), kinds: /enum Kind \{ (.*?) \}/.exec(code["LuaVm.h"])![1].split(", "), places: Object.fromEntries(["main", "initAfterStationedResourceLoaded__18GameSystemFunctionFv", "frameLoop__10GameSystemFv", "completeCameraParameters__2MRFv", "__vt__9GameScene", "getCreator__14NameObjFactoryFPCc", "processInitFunctionWithAnimArc__2MRFP9LiveActorRC12JMapInfoIterPCcPCcPCcb", "createHeaps__17HeapMemoryWatcherFv"].map((n) => [n, REGIONS.map((r) => { const a = lists[r].get(n); if (!a) throw new Error(`${n} is not in ${r}`); return a; })])) }));
const all = Buffer.concat([Buffer.from([0x4c, 0x55, 0x41, 0x4d]), Buffer.alloc(4), head, ...blobs]); all.writeUInt32BE(head.length, 4); const packed = deflateSync(all, { level: 9 }); writeFileSync(join(root, "web/lua-machine.bin"), packed);

if (process.env.LUA_MACHINE_NAMES) writeFileSync(process.env.LUA_MACHINE_NAMES, JSON.stringify([...known].filter(([, k]) => map.has(k.piece)).map(([n, k]) => [n, map.get(k.piece), k.at]))); // to find out where time goes
console.log(`${order.length} pieces, ${size} bytes of code and data, ${names.filter(Boolean).length} names of the game → ${packed.length} bytes (${relative(root, join(root, "web/lua-machine.bin"))})`);
if (lost.length) console.log(`${lost.length} functions cannot be used: ${lost.join(", ")}\n${[...bad].slice(0, 60).map((x) => x.join(" → ")).join("\n")}`);

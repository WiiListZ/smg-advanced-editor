// Puts the code of a mod together without a compiler. The machine that runs the scripts was compiled once
// (scripts/build-lua-machine.ts) and cut into pieces: here come the pieces a mod needs, its scripts as data,
// and what tells the game's loader how to join them (the form of the file is the one Kamek writes).
import { inflateSync } from "fflate";
import { EVENTS, MOD_EVENTS } from "./api.js";
import { OP, WIDE } from "./code.js";
import { nativeOf, nativesOf } from "./cpp.js";
import { codesOf, REGIONS, symbolsOf } from "./kamek.js";
import { assemble } from "./ppc.js";
import { leadsOf, roomOf } from "./project.js";
import { quicken, sharedCode } from "./quick.js";
const TEXT = 0, DATA = 1, EMPTY = 2, ADDR32 = 1, LO = 4, HI = 5, HA = 6, REL24 = 10, WRITE32 = 32, IF_WRITE32 = 36, BRANCH = 64, BRANCH_LINK = 65, ABSOLUTE = 0xfffffe, LOADER = 0x80001800, LOADER_ROOM = 0x1800;
const even = (n, a = 32) => (n + a - 1) & -a, hex = (v, n = 8) => (v >>> 0).toString(16).toUpperCase().padStart(n, "0");

/** web/lua-machine.bin → what link() takes */
export function openMachine(packed) {
  const all = inflateSync(packed), d = new DataView(all.buffer, all.byteOffset, all.length); if (d.getUint32(0) !== 0x4c55414d) throw new Error("The prepared code of the scripts cannot be read"); const n = d.getUint32(4), head = JSON.parse(new TextDecoder().decode(all.subarray(8, 8 + n))); let at = 8 + n;
  return { ...head, pieces: head.pieces.map(([kind, size, align, links]) => { const data = kind === EMPTY ? null : all.subarray(at, (at += size)); return { kind, size, align, data, links: Array.from({ length: links.length / 4 }, (_, i) => links.slice(i * 4, i * 4 + 4)) }; }) };
}

/** Data that is put together one value after the other, and points to other pieces. */
class Writer {
  bytes = []; links = []; constructor(all) { this.all = all; }
  u8(v) { this.bytes.push(v & 255); return this; } u16(v) { return this.u8(v >> 8).u8(v); } u32(v) { return this.u16(v >>> 16).u16(v); }
  number(v, size) { const b = new DataView(new ArrayBuffer(size)); if (size === 8) b.setFloat64(0, v); else b.setFloat32(0, v); for (let i = 0; i < size; i++) this.bytes.push(b.getUint8(i)); return this; }
  to(piece, add = 0) { if (piece !== null) this.links.push([this.bytes.length, ADDR32, piece, add]); return this.u32(0); }
  text(s) { return this.to(s === null ? null : this.all.text(s)); }
  align(n) { while (this.bytes.length % n) this.bytes.push(0); return this; }
  done(align = 4, kind = DATA) { return this.all.add({ kind, size: this.bytes.length, align, data: Uint8Array.from(this.bytes), links: this.links }); }
}
/** Pieces of the machine and new ones, and what each one is called. */
class Pieces {
  constructor(machine, region) { this.machine = machine; this.list = [...machine.pieces]; this.named = new Map(); this.texts = new Map(); this.places = machine.addresses[region]; }
  add(p) { this.list.push(p); return this.list.length - 1; }
  write() { return new Writer(this); }
  text(s) { if (!this.texts.has(s)) { const w = this.write(); for (const c of s) w.u8(c.charCodeAt(0)); this.texts.set(s, w.u8(0).done(1)); } return this.texts.get(s); }
  name(name, piece) { this.named.set(name, piece); }
  s32(name, v) { this.name(name, this.write().u32(v).done()); }
  /** Lays out everything the roots need. at: where it stays, or null when nobody knows it before the game does. → { memory, codeSize, size, commands, whereOf } */
  join(roots, at = null) {
    const seen = new Set(), order = [], todo = [...roots], end = (to) => { if (typeof to === "object") return -to.address; if (to >= 0) return to; const n = this.machine.names[-1 - to]; if (this.named.has(n)) return this.named.get(n); const a = this.places[-1 - to]; if (!a) throw new Error(`${n} is not in this version of the game`); return -a; };
    while (todo.length) { const i = todo.pop(); if (seen.has(i)) continue; seen.add(i); order.push(i); for (const l of this.list[i].links) { const t = end(l[2]); if (t >= 0) todo.push(t); } }
    const where = new Map(); let size = 0, codeSize = 0; for (const kind of [TEXT, DATA, EMPTY]) { for (const i of order) { const p = this.list[i]; if (p.kind !== kind) continue; size = even(size, p.align); where.set(i, size); size += p.size; } size = even(size); if (kind === DATA) codeSize = size; }
    const memory = new Uint8Array(size), d = new DataView(memory.buffer), commands = []; for (const i of order) if (this.list[i].data) memory.set(this.list[i].data, where.get(i));
    for (const i of order) for (const [off, type, to, add] of this.list[i].links) {
      const t = end(to), own = t >= 0, from = where.get(i) + off, value = (own ? where.get(t) + (at ?? 0) : -t) + add;
      if (type === REL24 && own) d.setUint32(from, (d.getUint32(from) & 0xfc000003) | ((value - (at ?? 0) - from) & 0x3fffffc));
      else if (at === null) commands.push(((type << 24) | from) >>> 0, value >>> 0);
      else if (type === ADDR32) d.setUint32(from, value); else if (type === LO) d.setUint16(from, value & 0xffff); else if (type === HI) d.setUint16(from, value >>> 16); else if (type === HA) d.setUint16(from, ((value + 0x8000) >>> 16) & 0xffff); else d.setUint32(from, (d.getUint32(from) & 0xfc000003) | ((value - at - from) & 0x3fffffc));
    }
    return { memory, codeSize, size, commands, whereOf: ([piece, add]) => where.get(piece) + add };
  }
}

const bytesOf = (words) => { const d = new DataView(new ArrayBuffer(words.length * 4)); words.forEach((w, i) => d.setUint32(i * 4, w)); return new Uint8Array(d.buffer); };
/** The part every quick function uses. → its piece */
function sharedPiece(all) { const { words, links, places } = sharedCode(), helpers = all.machine.entries, id = all.add({ kind: TEXT, size: words.length * 4, align: 32, data: bytesOf(words), links: links.map(([off, kind, name]) => [off, kind, ...helpers[name]]) }); return { id, places }; }
/** Quick code as a piece, and the record that says where each instruction begins in it. */
function quickOf(all, q, count, native, shared) {
  const piece = all.add({ kind: TEXT, size: q.words.length * 4, align: 4, data: bytesOf(q.words), links: q.links.map(([off, what, name]) => (what === "shared" ? [off, REL24, shared.id, shared.places[name]] : what === "machine" ? [off, REL24, ...all.machine.entries[name]] : what === "native" ? [off, REL24, ...all.machine.functions[name]] : what === "recordHigh" ? [off, HA, all.named.get("cNatives"), native.get(name) * 20] : what === "recordLow" ? [off, LO, all.named.get("cNatives"), native.get(name) * 20] : null)).filter(Boolean) });
  const w = all.write().to(piece); for (let i = 0; i < count; i++) w.u16(q.starts.get(i) || 0); return w.align(4).done();
}
function programOf(all, program, native, quick, shared) {
  const protos = all.write(); for (const [n, p] of program.protos.entries()) {
    const code = all.write(), lines = all.write(), ups = all.write(); for (let k = 0; k < p.code.length; k++) { const w = p.code[k]; code.u32(w); if (WIDE.has(w & 255)) { const x = p.code[++k]; code.u32((w & 255) === OP.NCALL ? native.get(program.natives[x]) : x); } }
    p.lines.forEach((n) => lines.u16(n)); p.ups.forEach((u) => ups.u16(u.from === "slot" ? u.at : u.from === "self" ? -1 : -2 - u.at)); protos.text(p.name).to(code.done()).to(lines.done(2)).to(p.ups.length ? ups.done(2) : null).u16(p.ups.length).u16(p.max).u8(p.params).u8(p.dots ? 1 : 0).align(4).to(quick?.protos[n].words ? quickOf(all, quick.protos[n], p.code.length, native, shared) : null);
  } if (quick) program = { ...program, consts: quick.consts };
  const consts = all.write(), globals = all.write(); for (const c of program.consts) { if (typeof c === "string") consts.u32(c.length).text(c); else if (typeof c === "number") consts.u32(-1).to(all.write().number(c, 8).done(8)); else { const w = all.write(); c.forEach((x) => w.number(x, 4)); consts.u32(-2).to(w.done()); } } for (const [n, slot] of program.globals) globals.text(n).u32(slot);
  return all.write().text(program.name).to(protos.done()).to(program.consts.length ? consts.done() : all.write().u32(0).text("").done()).u32(program.consts.length).u32(program.slots).to(program.globals.length ? globals.done() : all.write().u32(0).u32(0).done()).u32(program.globals.length).done();
}
function scriptOf(all, program, piece, uses) {
  const o = program.options, f = (x) => Number(x) || 0, args = all.write(); for (const a of program.args) args.text(a.name).u8(typeof a.value === "boolean" ? 1 : 0).align(8).number(+a.value, 8);
  const w = all.write().text(program.name).to(piece).text(o.model).text(o.animation).text(o.effects).text(o.talk); for (const b of [o.solid, o.falls, o.bumps, o.appears]) w.u8(b ? 1 : 0); for (const x of [o.touch, o.touchHeight, o.size, o.shadow, o.distance]) w.number(f(x), 4);
  w.to(program.args.length ? args.done(8) : null).u32(program.args.length); for (const e of Object.keys(EVENTS)) w.u16(program.events[e] ?? -1); return w.align(4).u32(uses).done();
}
/** The instructions of an object: they add what it is and go to the function that makes it. */
function creatorOf(all, make, what, add = 0) { return all.add({ kind: TEXT, size: 12, align: 4, data: Uint8Array.from([0x3c, 0x80, 0, 0, 0x38, 0x84, 0, 0, 0x48, 0, 0, 0]), links: [[2, HA, what, add], [6, LO, what, add], [8, REL24, make[0], make[1]]] }); }

/** The names the scripts give that the machine does not know by itself: these have to come from a list of the symbols of the game. */
export function unknownNames(machine, scripts) { const there = new Set(machine.names); for (const n of Object.keys(machine.places)) there.add(n); return symbolsOf(scripts.map((s) => s.kamek)).names.filter((n) => !there.has(n)); }
/** Where the machine knows the named things of the game to be: { SB4E: { name: address } } */
export function knownPlaces(machine, names) { const want = new Set(names); return Object.fromEntries(REGIONS.map((r, k) => { const out = {}; machine.names.forEach((n, i) => { if (n && want.has(n) && machine.addresses[r][i]) out[n] = machine.addresses[r][i]; }); for (const [n, l] of Object.entries(machine.places)) if (want.has(n)) out[n] = l[k]; return [r, out]; })); }

/** The file the game loads. scripts, copies: as in moduleFiles. addresses: { SB4E: { name: address } } for the names in the scripts. → { data, size, empty, pieces }
 *  quick: gets the quick code of each script, or null for bytecode only.
 *  trial: for the tests, the name of a script to run away from the game. → { memory, size, start, program }, for the place "base" */
export function link(machine, { region = "SB4E", scripts = [], copies = [], addresses = {}, quick = () => {}, trial = "", base = 0 }) {
  const all = new Pieces(machine, region), at = REGIONS.indexOf(region); if (at < 0) throw new Error("Unknown region"); const place = (n) => machine.places[n][at], entry = machine.entries, extra = [], hooks = [], here = { ...addresses[region] };
  const far = (id, address, ...values) => extra.push(((id << 24) | ABSOLUTE) >>> 0, address >>> 0, ...values.map((v) => v >>> 0)), hook = (id, address, what) => hooks.push([id, address, what]);
  const makers = all.write(); let makerCount = 0, tried = null; const maker = (name, make, what, add) => { makers.text(name).to(creatorOf(all, make, what, add)); makerCount++; };
  if (scripts.length) {
    const keys = nativesOf(scripts.map((s) => s.program)), native = new Map(keys.map((k, i) => [k, i])), uses = [...new Set(scripts.flatMap((s) => [...s.uses]))].reduce((n, u) => { const bit = machine.uses[u.replace(/\W/g, "_").toUpperCase()]; if (!bit) throw new Error(`No use ${u}`); return n | bit; }, 0);
    const table = all.write(); for (const k of keys) { const f = nativeOf(k), fn = machine.functions[k]; if (fn === undefined) throw new Error(`The prepared code of the scripts does not have ${k}: it is older than the editor`); table.text(k); if (fn) table.to(fn[0], fn[1]); else table.u32(0); table.text(f.signs).text(f.spec).u8(machine.kinds.indexOf(f.kind)).u8(f.prop ? 1 : 0).align(4); }
    all.name("cNatives", table.done()); all.s32("cNativeCount", keys.length);
    const shared = quick ? sharedPiece(all) : null; all.name("cQuick", shared ? shared.id : all.add({ kind: TEXT, size: 8, align: 4, data: bytesOf([0x38600000, 0x4e800020]), links: [] }));
    const about = (k) => { const f = nativeOf(k); return { signs: f.signs, own: f.own, kind: f.kind, body: f.body?.("f").join("\n") || "" }; }, program = new Map(scripts.map((s) => { const q = quick ? quicken(s.program, { mod: s.mod || s.module, object: !s.mod && !s.module, index: native, about }) : null; if (q) for (const p of q.protos) for (const l of p.links || []) if (l[1] === "index") p.words[(l[0] - 2) / 4] += native.get(l[2]) * 4; quick?.(s.name, q); return [s.name, programOf(all, s.program, native, q, shared)]; })); if (trial) tried = program.get(trial); const own = scripts.filter((s) => s.module), mods = scripts.filter((s) => s.mod);
    const modules = all.write(); for (const s of own) modules.text(s.name).to(program.get(s.name)).u32(0).u32(0).u32(0).u32(0).u32(0).u32(0); if (!own.length) for (let i = 0; i < 8; i++) modules.u32(0); all.name("cModules", modules.done(8)); all.s32("cModuleCount", own.length);
    const leads = leadsOf(scripts); all.name("cLeads", all.add({ kind: EMPTY, size: 20 * Math.max(1, leads), align: 4, data: null, links: [] })); all.s32("cLeadCount", leads);
    const list = all.write(); for (const s of mods) { const m = all.write().text(s.name).to(program.get(s.name)); for (const e of Object.keys(MOD_EVENTS)) m.u16(s.program.events[e] ?? -1); list.to(m.done()); } if (!mods.length) list.u32(0); all.name("cMods", list.done()); all.s32("cModCount", mods.length); all.s32("cModRoom", roomOf(scripts));
    const symbols = all.write(), address = (n) => { const a = here[n]; if (!a) throw new Error(`"${n}" is not in the list of the game's names for ${region}`); return a; }; for (const n of symbolsOf(scripts.map((s) => s.kamek)).names) symbols.text(n).u32(address(n));
    for (const text of codesOf(scripts.map((s) => s.kamek))) { const { words, links } = assemble(text), d = new DataView(new ArrayBuffer(words.length * 4)); words.forEach((w, i) => d.setUint32(i * 4, w)); symbols.text(text).to(all.add({ kind: TEXT, size: words.length * 4, align: 4, data: new Uint8Array(d.buffer), links: links.map(([off, type, p]) => [off, type, { address: (p.name ? address(p.name) : 0) + p.offset }, 0]) })); }
    all.name("cSymbols", symbols.u32(0).u32(0).done());
    for (const s of scripts) if (!s.module && !s.mod) maker(s.name, entry.createScript, scriptOf(all, s.program, program.get(s.name), uses));
    for (const n of new Set(scripts.flatMap((s) => s.kamek.objects))) maker(n, entry.createBuilt, all.text(n));
    if (mods.length) { hook(BRANCH_LINK, place("main") + 0xe4, entry.startGame); hook(BRANCH, place("initAfterStationedResourceLoaded__18GameSystemFunctionFv") + 4, entry.readyGame); hook(BRANCH_LINK, place("frameLoop__10GameSystemFv") + 0x30, entry.updateGame); hook(BRANCH_LINK, place("completeCameraParameters__2MRFv") + 0x10, entry.closeCameras); hook(ADDR32, place("__vt__9GameScene") + 0x10, entry.startLevel); }
    for (const p of scripts.flatMap((s) => s.kamek.patches)) {
      const to = (p.place.name ? address(p.place.name) : 0) + p.place.offset, how = p.how === "write16" ? 1 : p.how === "write8" ? 2 : 0, word = (v) => (p.how === "writeFloat" ? new Uint32Array(new Float32Array([v]).buffer)[0] : v >>> 0), value = p.how === "nop" ? 0x60000000 : word(p.value);
      if (p.original === undefined) far(WRITE32 + how, to, value); else far(IF_WRITE32 + how, to, value, word(p.original));
    }
  }
  if (copies.length) {
    const table = all.write(); copies.forEach((c) => table.text(c.name).text(c.object).text(c.model || c.object)); const piece = table.done(); all.name("cCopies", piece); all.s32("cCopyCount", copies.length); copies.forEach((c, i) => maker(c.name, entry.createCopy, piece, i * 12));
    for (const off of [0x1ac, 0x7d0]) hook(BRANCH_LINK, place("processInitFunctionWithAnimArc__2MRFP9LiveActorRC12JMapInfoIterPCcPCcPCcb") + off, entry.initCopyModel);
  }
  if (makerCount) { all.name("cMakers", makers.done()); all.s32("cMakerCount", makerCount); hook(BRANCH_LINK, place("getCreator__14NameObjFactoryFPCc") + 0x18, entry.isKnownObject); hook(BRANCH_LINK, place("getCreator__14NameObjFactoryFPCc") + 0x28, entry.creatorOfObject); }
  if (trial) { const what = [tried, 0], out = all.join([entry.tryScript[0], tried], base); return { memory: out.memory, size: out.size, start: out.whereOf(entry.tryScript) + base, program: out.whereOf(what) + base, whereOf: (at) => out.whereOf(at) + base }; }
  const out = all.join(hooks.map((h) => h[2][0])); for (const [id, address, what] of hooks) far(id, address, out.whereOf(what));
  const commands = [...out.commands, ...extra], data = new Uint8Array(32 + out.codeSize + commands.length * 4), d = new DataView(data.buffer); data.set([0x4b, 0x61, 0x6d, 0x65, 0x6b, 0]); d.setUint16(6, 2); d.setUint32(8, out.size - out.codeSize); d.setUint32(12, out.codeSize); data.set(out.memory.subarray(0, out.codeSize), 32); commands.forEach((v, i) => d.setUint32(32 + out.codeSize + i * 4, v));
  return { data, code: out.codeSize, empty: out.size - out.codeSize };
}
/** The lines of memory patches that make the game read that file as it starts. */
export function loaderPatches(machine, region) {
  const all = new Pieces(machine, region), { loadCode, roomLeft } = machine.entries, at = machine.places.createHeaps__17HeapMemoryWatcherFv[REGIONS.indexOf(region)]; all.name("cCodePath", all.text(`/CustomCode/CustomCode_${region}.bin`));
  const out = all.join([loadCode[0], roomLeft[0]], LOADER); if (out.size > LOADER_ROOM) throw new Error("The loader is too long"); const line = (offset, value) => `<memory offset="0x${hex(offset)}" value="${value}" />`, call = (from, what) => line(from, hex(0x48000001 | ((LOADER + out.whereOf(what) - from) & 0x3fffffc)));
  return [line(LOADER, Array.from(out.memory, (b) => hex(b, 2)).join("")), call(at + 0x30, loadCode), call(at + 0x90, roomLeft)];
}

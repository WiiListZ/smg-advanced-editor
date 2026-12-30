// The code of a mod, put together without a compiler: the file has to be the one the game's loader reads.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { allNatives } from "../web/js/lua/cpp.js";
import { compile } from "../web/js/lua/compile.js";
import { knownPlaces, link, loaderPatches, openMachine, unknownNames } from "../web/js/lua/link.js";
import { SAMPLES } from "../web/js/lua/samples.js";

const machine = openMachine(new Uint8Array(readFileSync(join(import.meta.dir, "../web/lua-machine.bin")))), REGIONS = ["SB4E", "SB4P", "SB4J", "SB4K", "SB4W"];
const script = (name: string, text: string) => { const c: any = compile(name, text, { modules: ["Tools"] } as any); expect(c.errors).toEqual([]); return { name, text, program: c.program, uses: c.uses, kamek: c.kamek, module: c.info.module, mod: !!c.info.mod }; };
/** Reads the file as the loader does and puts it somewhere. */
function load(data: Uint8Array, base = 0x80800000) {
  const d = new DataView(data.buffer, data.byteOffset, data.length), code = d.getUint32(12), empty = d.getUint32(8), memory = new Uint8Array(code + empty), m = new DataView(memory.buffer), far: [number, number, number][] = []; expect(new TextDecoder().decode(data.subarray(0, 5))).toBe("Kamek"); expect(d.getUint16(6)).toBe(2); memory.set(data.subarray(32, 32 + code));
  for (let at = 32 + code; at < data.length;) {
    const head = d.getUint32(at), id = head >>> 24, away = (head & 0xffffff) === 0xfffffe; at += 4; const where = away ? d.getUint32(at) : head & 0xffffff; if (away) at += 4; const v = d.getUint32(at); at += 4; const to = v >= 0x80000000 ? v : base + v; if (id >= 35 && id <= 38) at += 4;
    if (away) { far.push([id, where, to]); continue; } expect(where).toBeLessThan(code); expect(to).toBeGreaterThanOrEqual(0x80000000); if (v < 0x80000000) expect(v).toBeLessThanOrEqual(code + empty);
    if (id === 1) m.setUint32(where, to); else if (id === 4) m.setUint16(where, to & 0xffff); else if (id === 5) m.setUint16(where, to >>> 16); else if (id === 6) m.setUint16(where, (to + 0x8000) >>> 16); else if (id === 10) m.setUint32(where, (m.getUint32(where) & 0xfc000003) | ((to - base - where) & 0x3fffffc)); else throw new Error(`command ${id}`);
  }
  const text = (at: number) => { let s = ""; for (let i = at - base; memory[i]; i++) s += String.fromCharCode(memory[i]); return s; }; return { m, far, text, base, size: code + empty };
}

test("the prepared machine has every function a script can use, in every region", () => {
  const known = allNatives().filter((k: string) => k in machine.functions); expect(known.length).toBe(allNatives().length);
  for (const r of REGIONS) expect(machine.names.every((n: string, i: number) => !n || /^c[A-Z]/.test(n) || machine.addresses[r][i] >= 0x80000000)).toBe(true);
});
test("every sample becomes code in every region", () => {
  for (const s of SAMPLES as any[]) { const one = script("Sample", s.code), names = unknownNames(machine, [one]); for (const region of REGIONS) { const places = knownPlaces(machine, one.kamek.symbols) as any; for (const n of names) places[region][n] = 0x80123450; const { far } = load(link(machine, { region, scripts: [one], addresses: places } as any).data); expect(far.length).toBeGreaterThan(one.module ? -1 : 1); } }
});
test("the game finds the objects of the mod by their names", () => {
  const lift = script("MyLift", (SAMPLES as any[]).find((s) => s.id === "lift").code), { m, far, text, base } = load(link(machine, { region: "SB4E", scripts: [lift], copies: [{ name: "RedGoomba", object: "Kuribo", model: "Kuribo" }] } as any).data);
  const at = machine.places.getCreator__14NameObjFactoryFPCc[0]; expect(far.filter((f) => f[1] === at + 0x18 || f[1] === at + 0x28).map((f) => f[0])).toEqual([65, 65]);
  // A creator adds what the object is and goes on to the function that makes it.
  const makers: string[] = []; for (let i = 0; i + 8 <= m.byteLength; i += 4) { const name = m.getUint32(i), make = m.getUint32(i + 4); if (name < base || make < base || make >= base + m.byteLength - 12 || make % 4 || m.getUint16(make - base) !== 0x3c80 || m.getUint16(make - base + 4) !== 0x3884) continue; const what = ((m.getUint16(make - base + 2) << 16) + m.getInt16(make - base + 6)) >>> 0; makers.push(`${text(name)}: ${text(m.getUint32(what - base))}`); }
  expect(makers.sort()).toEqual(["MyLift: MyLift", "RedGoomba: RedGoomba"]);
});
test("copies alone need almost nothing, and nothing at all is a file with nothing in it", () => {
  const r = link(machine, { region: "SB4P", copies: [{ name: "RedGoomba", object: "Kuribo", model: "Kuribo" }] } as any); expect(r.data.length).toBeLessThan(2048); expect(load(r.data).far.length).toBe(4); expect(link(machine, { region: "SB4P" } as any).data.length).toBe(32);
});
test("what a script writes over the game goes where it says", () => {
  const s = script("Patch", 'mod {}\nkamek.write32("control__9LiveActorFv+0x8", 0x60000000)\nkamek.write16("control__9LiveActorFv", 7, 5)\n'), { far } = load(link(machine, { region: "SB4E", scripts: [s], addresses: { SB4E: { control__9LiveActorFv: 0x80200000 } } } as any).data);
  expect(far.filter((f) => f[1] >= 0x80200000 && f[1] < 0x80200010).map((f) => f.slice(0, 2))).toEqual([[32, 0x80200008], [37, 0x80200000]]);
});
test("the loader fits where it goes and is called twice while the heaps are made", () => {
  for (const [i, r] of REGIONS.entries()) { const l = loaderPatches(machine, r), at = machine.places.createHeaps__17HeapMemoryWatcherFv[i]; expect(l.length).toBe(3); expect(l[0]).toStartWith('<memory offset="0x80001800" value="'); expect(l[0].length / 2).toBeLessThan(0x1800); for (const [k, off] of [[1, 0x30], [2, 0x90]]) { const [, where, word] = /offset="(0x\w+)" value="(\w+)"/.exec(l[k])!, v = parseInt(word, 16); expect(Number(where)).toBe(at + off); expect(v & 0xfc000003).toBe(0x48000001); const to = (at + off + (((v & 0x3fffffc) << 6) >> 6)) >>> 0; expect(to).toBeGreaterThanOrEqual(0x80001800); expect(to).toBeLessThan(0x80003000); } }
});
test("a script of the whole game starts beside Galaxy Level Engine, which rewrites the end of GameSystem::initAfterStationedResourceLoaded", () => {
  const whole = script("Whole", "mod {}\nfunction onStart() print(1) end\n"), end: Record<string, number> = { SB4E: 0x804b69d4, SB4P: 0x804b69d4, SB4J: 0x804b69d4, SB4K: 0x804b6a44, SB4W: 0x804b6a44 };
  for (const region of REGIONS) {
    const { far } = load(link(machine, { region, scripts: [whole] } as any).data), i = REGIONS.indexOf(region); expect(far.filter(([, at]) => at >= end[region] && at < end[region] + 0x18)).toEqual([]);
    expect(far.find(([, at]) => at === machine.places.completeCameraParameters__2MRFv[i] + 0x10)?.[0]).toBe(65); // its camera is ready in every level
    expect(far.find(([, at]) => at === machine.places.initAfterStationedResourceLoaded__18GameSystemFunctionFv[i] + 4)?.[0]).toBe(64);
  }
});

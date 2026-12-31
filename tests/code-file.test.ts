// What the editor tells of the code a mod came with: the compiled file, its scripts wherever they are, and its modules in C++.
import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { strToU8 } from "fflate";
import { within } from "../src/syati.ts";
import { XmlOverlay } from "../web/js/core/overlay.js";
import { functionsAt, readCodeFile } from "../web/js/lua/code-file.js";
import { compile } from "../web/js/lua/compile.js";
import { SAMPLES } from "../web/js/lua/samples.js";
import { knownPlaces, link, openMachine } from "../web/js/lua/link.js";

const machine = openMachine(new Uint8Array(readFileSync(join(import.meta.dir, "../web/lua-machine.bin")))), made: string[] = []; afterEach(() => { for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true }); });
const sample = (id: string) => (SAMPLES as any[]).find((s) => s.id === id).code as string, script = (name: string, text: string) => { const c: any = compile(name, text, { modules: [] } as any); expect(c.errors).toEqual([]); return { name, text, program: c.program, uses: c.uses, kamek: c.kamek, module: c.info.module, mod: !!c.info.mod }; };
/** A file as Kamek writes it of a list of names with functions, like the factories of Syati. more: other commands. */
function kamek(rows: string[], more: number[] = []) {
  const code: number[] = [], links: number[] = [], functions = rows.map(() => { const at = code.length; for (const w of [0x9421fff0, 0x7c0802a6, 0x4e800020]) code.push(w >>> 24, (w >> 16) & 255, (w >> 8) & 255, w & 255); return at; }), texts = rows.map((n) => { const at = code.length; for (const c of n) code.push(c.charCodeAt(0)); code.push(0); return at; });
  while (code.length % 4) code.push(0); rows.forEach((_, i) => { links.push((1 << 24) | code.length, texts[i], (1 << 24) | (code.length + 4), functions[i]); for (let k = 0; k < 8; k++) code.push(0); });
  const words = [...links, ...more], data = new Uint8Array(32 + code.length + words.length * 4), d = new DataView(data.buffer); data.set(strToU8("Kamek\0")); d.setUint16(6, 2); d.setUint32(8, 64); d.setUint32(12, code.length); data.set(code, 32); words.forEach((w, i) => d.setUint32(32 + code.length + i * 4, w >>> 0)); return data;
}

test("the objects and the changed places of compiled C++ are read from the file", () => {
  const far = (id: number, at: number, ...v: number[]) => [((id << 24) | 0xfffffe) >>> 0, at, ...v], r: any = readCodeFile(kamek(["Spinner", "Blocker", "not a name"], [...far(65, 0x803394c0, 0), ...far(32, 0x80200000, 0x60000000), ...far(36, 0x80200004, 1, 2), ...far(64, 0x803394c0, 0)]));
  expect(r.names).toEqual(["Blocker", "Spinner"]); expect(r.changes).toEqual([0x80200000, 0x80200004, 0x803394c0]); expect(r.ours).toBe(false);
  expect(functionsAt(r.changes, new Map([["b__1BFv", 0x80339000], ["a__1AFv", 0x80200000], ["far__1FFv", 0x80500000]]))).toEqual([{ name: "a__1AFv", places: 2 }, { name: "b__1BFv", places: 1 }]); expect(functionsAt([0x80000004], new Map([["a", 0x80200000]]))).toEqual([]); expect(functionsAt([1], new Map())).toEqual([]);
});
test("a file made from scripts says so, with its objects and not the functions of Lua", () => {
  const scripts = [script("MyLift", sample("lift")), script("Rules", sample("whole-game"))], r: any = readCodeFile(link(machine, { region: "SB4E", scripts, copies: [{ name: "RedGoomba", object: "Kuribo", model: "Kuribo" }], addresses: knownPlaces(machine, []) } as any).data);
  expect(r.ours).toBe(true); expect(r.names).toEqual(["MyLift", "RedGoomba"]); expect(r.changes.length).toBeGreaterThan(5); expect(r.memory).toBeGreaterThan(r.changes.length);
});
test("what is no such file, or is cut short, does not break anything", () => {
  expect(readCodeFile(null)).toBe(null); expect(readCodeFile(new Uint8Array(10))).toBe(null); expect(readCodeFile(strToU8("x".repeat(64)))).toBe(null); const whole = kamek(["Spinner"]); expect(readCodeFile(whole.slice(0, 40))).toBe(null); expect((readCodeFile(whole.slice(0, whole.length - 5)) as any).names.length).toBeLessThan(2);
  const strange = kamek(["Spinner"], [0x77000000, 1, 2]); expect((readCodeFile(strange) as any).names).toEqual(["Spinner"]);
});

const disk = (paths: string[]) => ({ list: async (dir: string, deep = false) => { const at = `${dir}/`, out = new Map<string, any>(); for (const p of paths) if (p.startsWith(at)) { const rest = p.slice(at.length), first = rest.split("/")[0]; if (deep) out.set(rest, { path: rest, dir: false, size: 1, time: 1 }); else out.set(first, { path: first, dir: first !== rest, size: 1, time: 1 }); } return [...out.values()]; } }) as any;
const xml = (folder: string, root = "") => `<wiidisc version="1"><id game="SB4"><region type="E"/></id><options><section name="Neo"><option name="Neo"><choice name="On"><patch id="neo"/></choice></option></section></options><patch id="neo"${root}>${folder}</patch></wiidisc>`;
test("scripts beside the files of a mod with an XML are found there, and are no files of the disc", async () => {
  const at = async (text: string, paths: string[]) => { const o: any = new XmlOverlay(disk(["sd/riivolution/Neo.xml", ...paths]), "sd/riivolution/Neo.xml", text); await o.refresh(); return o; }, all = '<folder external="/Neo" disc="/" recursive="true"/>';
  let o = await at(xml(all), ["sd/Neo/ObjectData/Coin.arc", "sd/Neo/scripts/Enemies/Chaser.lua", "sd/Neo/scripts/Enemies/pack.json"]); expect(o.home).toBe("sd/Neo"); expect([...o.files.keys()]).toEqual(["objectdata/coin.arc"]); expect(o.places).toContain("sd/Neo"); expect(o.own).toEqual(["sd/Neo"]);
  o = await at(xml('<folder external="/Neo/files/ObjectData" disc="/ObjectData"/>'), ["sd/Neo/files/ObjectData/Coin.arc", "sd/Neo/scripts/Chaser.lua"]); expect(o.home).toBe("sd/Neo");
  // Without any, and with those this editor made: where they always were.
  o = await at(xml(all), ["sd/Neo/ObjectData/Coin.arc"]); expect(o.home).toBe("sd/riivolution/Neo"); o = await at(xml(all), ["sd/Neo/ObjectData/Coin.arc", "sd/Neo/scripts/A.lua", "sd/riivolution/Neo/scripts/B.lua"]); expect(o.home).toBe("sd/riivolution/Neo"); o = await at(xml('<folder external="ObjectData" disc="/ObjectData"/>', ' root="/Neo"'), ["sd/Neo/ObjectData/Coin.arc", "sd/Neo/scripts/A.lua"]); expect(o.home).toBe("sd/Neo");
  // Never those of another mod in the same root.
  o = await at(xml(all), ["sd/Neo/ObjectData/Coin.arc", "sd/Other/scripts/A.lua", "sd/scripts/B.lua"]); expect(o.home).toBe("sd/riivolution/Neo");
});
test("the modules in C++ of a mod are found, and nothing else is looked into", async () => {
  const d = mkdtempSync(join(tmpdir(), "code-file-")); made.push(d); const put = (p: string, t = "{}") => { mkdirSync(dirname(join(d, p)), { recursive: true }); writeFileSync(join(d, p), t); }, names = async (places: any[]) => (await within(places)).map((m) => `${m.name}: ${basename(dirname(m.path))}`);
  put("Mod/Syati/Modules/Spin/ModuleInfo.json", '\ufeff{"Name":"Spinner","Author":"Ann"}'); put("Mod/Syati/Modules/Spin/source/Main.cpp", "x"); put("Mod/Syati/Modules/Spin/deps/Inner/ModuleInfo.json"); put("Mod/things/Bad/ModuleInfo.json", "{"); put("Mod/files/ObjectData/No/ModuleInfo.json"); put("Mod/.git/No/ModuleInfo.json"); put("Other/Modules/Far/ModuleInfo.json"); put("Modules/Near/ModuleInfo.json");
  expect(await names([{ path: join(d, "Mod"), all: true }])).toEqual(["Bad: things", "Spinner: Modules"]); expect(await names([{ path: d, all: false }])).toEqual(["Near: Modules"]); expect(await names([{ path: join(d, "Mod"), all: true }, { path: join(d, "Mod"), all: false }])).toEqual(["Bad: things", "Spinner: Modules"]); expect(await names([{ path: join(d, "Nowhere"), all: true }, { path: "", all: true }])).toEqual([]);
  const [bad, spin] = await within([{ path: join(d, "Mod"), all: true }]); expect(bad.error).toContain("cannot be read"); expect([spin.author, spin.folder, spin.files]).toEqual(["Ann", "Spin", ["ModuleInfo.json", "deps/Inner/ModuleInfo.json", "source/Main.cpp"]]);
});

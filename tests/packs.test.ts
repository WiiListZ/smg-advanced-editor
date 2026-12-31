// Packs of scripts: folders with a pack.json, on and off, in and out as a .zip, and what modules in C++ become.
import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { sources } from "../src/syati.ts";
import { History } from "../web/js/core/history.js";
import { discPath, goodPack, packInfo, packNameOf, packText } from "../web/js/core/packs.js";
import { meetPack, readScripts, zipOfPack } from "../web/js/core/script-files.js";
import { Scripts } from "../web/js/core/scripts.js";
import { OWN } from "../web/js/data/own-objects.js";
import { madeFrom, modulesOf, together } from "../web/js/lua/convert/index.js";
import { compile } from "../web/js/lua/compile.js";
import { clashes } from "../web/js/lua/kamek.js";

afterEach(() => OWN.clear());
/** A folder of scripts in memory, with the history and the saving of a game. */
async function open(files: Record<string, string>) {
  const disk = new Map(Object.entries(files)), times = new Map(Object.keys(files).map((k) => [k, 1])), history = new History(() => {}), at = (p: string) => p.replace(/^m\/scripts\//, "");
  const game: any = { id: "smg2", overlay: { home: "m" }, touched: new Set(), history, edit: (...a: any[]) => (history as any).edit(...a), disk: { list: async () => [...disk.keys()].map((path) => ({ path, time: times.get(path) })), read: async (p: string) => (disk.has(at(p)) ? strToU8(disk.get(at(p))!) : null), write: async (p: string, d: Uint8Array) => { disk.set(at(p), strFromU8(d)); times.set(at(p), (times.get(at(p)) || 0) + 1); }, remove: async (p: string) => { disk.delete(at(p)); } } };
  const s: any = game.scripts = await Scripts.open(game); return { s, disk, times, history: history as any, names: () => s.list.map((f: any) => f.path.slice(8)) };
}
const coin = 'object { model = "Coin" }\n', tools = "return {}\n";

test("a pack is a folder, with or without a pack.json", async () => {
  const { s } = await open({ "Lift.lua": coin, "Bosses/Boss.lua": coin, "Bosses/pack.json": '{ "version": 2, "author": ["A", "B"], "on": false, "page": "x" }', "By hand/Door.lua": coin, ".editor/api.lua": "x = 1", "Bosses/files/ObjectData/X.arc": "x", "Bosses/more/Deep.lua": coin, "pack.json": "{}" });
  expect(s.packs.map((p: any) => [p.name, p.on, p.info.version, p.info.author, p.scripts.map((f: any) => f.name)])).toEqual([["Bosses", false, "2", "A, B", ["Boss"]], ["By hand", true, "", "", ["Door"]]]); expect(s.list.map((f: any) => f.name)).toEqual(["Boss", "Door", "Lift"]);
  s.setPack("Bosses", { author: "C" }); expect(JSON.parse(s.folders.get("Bosses").text)).toEqual({ version: 2, author: "C", on: false, page: "x" }); s.turn("By hand", false); expect(s.pack("By hand").on).toBe(false);
});
test("what is off stays out of the game, and still knows its own", async () => {
  const { s, history } = await open({ "Tools.lua": tools, "P/Lift.lua": 'object { model = "Coin" }\nlocal t = require("Own")\nlocal u = require("Tools")\n', "P/Own.lua": tools, "User.lua": 'object {}\nlocal t = require("Own")\n' }), names = (l: any[]) => l.map((f) => f.name);
  expect(names(s.active)).toEqual(["Lift", "Own", "Tools", "User"]); expect(names(s.broken)).toEqual([]);
  s.turn("P", false); expect(names(s.active)).toEqual(["Tools", "User"]); expect(names(s.broken)).toEqual(["User"]); expect(s.get("Lift").result.errors).toEqual([]); expect([OWN.get("Lift").off, OWN.get("Lift").model, OWN.get("User").off]).toEqual(["P", "Coin", undefined]);
  history.undo(); expect(s.isOn("P")).toBe(true); expect(OWN.get("Lift").off).toBeUndefined(); expect(names(s.broken)).toEqual([]);
});
test("scripts go in and out of packs, and the files follow", async () => {
  const { s, disk, names, history } = await open({ "Lift.lua": coin, "Tools.lua": tools }); s.makePack("My pack", { author: "Me" }, [s.get("Lift")]); expect(names()).toEqual(["My pack/Lift.lua", "Tools.lua"]); s.move([s.get("Tools")], "My pack"); await s.writeOut(); expect([...disk.keys()].sort()).toEqual(["My pack/Lift.lua", "My pack/Tools.lua", "My pack/pack.json"]);
  expect(await s.catchUp()).toEqual({ changed: [], both: [] }); s.rename("Lift", "Lift2"); expect(names()).toContain("My pack/Lift2.lua"); s.renamePack("My pack", "Other"); await s.writeOut(); expect([...disk.keys()].sort()).toEqual(["Other/Lift2.lua", "Other/Tools.lua", "Other/pack.json"]); expect(s.pack("Other").info.author).toBe("Me");
  s.removePack("Other", true); expect(names()).toEqual(["Lift2.lua", "Tools.lua"]); expect(s.packs).toEqual([]); history.undo(); s.removePack("Other", false); expect(names()).toEqual([]); history.undo(); expect(names()).toEqual(["Other/Lift2.lua", "Other/Tools.lua"]);
  s.create("New", coin, "Other"); expect(s.get("New").pack).toBe("Other"); s.create("New", tools); expect(s.list.filter((f: any) => f.name === "New")).toHaveLength(1);
});
test("names of packs", async () => {
  const { s } = await open({ "Bosses/A.lua": coin }); expect([s.packProblem("bosses"), s.packProblem("Bosses", "Bosses"), s.packProblem("bosses", "Bosses"), s.packProblem(""), s.packProblem("a/b"), s.packProblem("My pack-2")].map(Boolean)).toEqual([true, false, false, true, true, false]);
  expect(["Città d'oro.zip", "../x", "con", "a:b", "!!", "x".repeat(60)].map(packNameOf)).toEqual(["Citta d oro", "x", "Pack", "a b", "Pack", "x".repeat(40)]); expect([goodPack("a."), goodPack("a "), goodPack(".a"), goodPack("nul"), goodPack("A")]).toEqual([false, false, false, false, true]);
});
test("another program can add, change and take away a pack", async () => {
  const { s, disk, times } = await open({ "Lift.lua": coin }); disk.set("New/Door.lua", coin); times.set("New/Door.lua", 1); disk.set("New/pack.json", '{ "version": "1.0" }'); times.set("New/pack.json", 1); expect((await s.catchUp()).changed.sort()).toEqual(["Door", "Pack New"]); expect(s.pack("New").info.version).toBe("1.0");
  s.write("Door", tools); disk.set("New/Door.lua", "x = 1\n"); times.set("New/Door.lua", 2); const { both } = await s.catchUp(); expect(both.map((b: any) => b.name)).toEqual(["Door"]); s.take(both[0].file, both[0].text); expect(s.get("Door").text).toBe("x = 1\n");
  disk.delete("New/Door.lua"); disk.delete("New/pack.json"); await s.catchUp(); expect(s.packs).toEqual([]);
});
test("two scripts with one name: only the first goes into the game", async () => { const { s } = await open({ "A/Lift.lua": coin, "B/Lift.lua": 'object { model = "Kinopio" }\n' }), [a, b] = s.list; expect(s.active).toEqual([a]); expect([s.doubleOf(a), s.doubleOf(b)]).toEqual([null, a]); s.turn("A", false); expect(s.active).toEqual([b]); s.write(b, tools); expect([a.text, b.text]).toEqual([coin, tools]); });

test("what a pack.json says is taken with care", () => {
  expect(packInfo("{ nope")).toMatchObject({ version: "", on: true, files: [] }); expect(packInfo('[1]').on).toBe(true); expect(packInfo('{ "files": ["ObjectData/X.arc", "../x", "ObjectData/../../x", 4, "objectdata/X.arc", "Windows/x.dll"], "description": 5 }')).toMatchObject({ files: ["ObjectData/X.arc"], description: "5" });
  expect(["ObjectData/A.arc", "objectdata\\B.arc", "ObjectData", "ObjectData/.x", "ObjectData/a/../b", "C:/x", "sys/main.dol"].map(discPath)).toEqual(["ObjectData/A.arc", "ObjectData/B.arc", null, null, null, null, null]); expect(JSON.parse(packText('{ "on": false, "page": 1 }', { on: true, version: "" }))).toEqual({ page: 1 });
});
test("a pack goes out as a .zip and comes in again", () => {
  const model = new Uint8Array([1, 2, 3]), zip = zipOfPack({ name: "My pack", info: { version: "1.2", author: "Me", description: "Things.", on: false } as any, scripts: [{ name: "Lift", text: 'local t = require("Tools")' }, { name: "Tools", text: tools }], files: [{ path: "ObjectData/MyLift.arc", data: model }] }); expect(zip.name).toBe("My pack.zip");
  expect(Object.keys(unzipSync(zip.data)).sort()).toEqual(["My pack/Lift.lua", "My pack/Tools.lua", "My pack/files/ObjectData/MyLift.arc", "My pack/pack.json"]);
  const r: any = readScripts([{ name: "renamed.zip", data: zip.data }]); expect([r.scripts, r.modules, r.left]).toEqual([[], [], []]); const [p] = r.packs; expect([p.name, p.info.version, p.info.author, p.info.on, p.info.files]).toEqual(["My pack", "1.2", "Me", true, ["ObjectData/MyLift.arc"]]); expect(p.scripts.map((x: any) => x.name)).toEqual(["Lift", "Tools"]); expect(p.files).toEqual([{ path: "ObjectData/MyLift.arc", data: model }]);
});
test("a .zip can have several packs, loose scripts and things that do not belong on the disc", () => {
  const t = (s: string) => strToU8(s), r: any = readScripts([{ name: "all.zip", data: zipSync({ "repo-main/A/pack.json": t("{}"), "repo-main/A/One.lua": t(coin), "repo-main/B/pack.json": t('{ "name": "Bee!" }'), "repo-main/B/One.lua": t(tools), "repo-main/B/files/../../evil.arc": t("x"), "repo-main/B/files/sys/main.dol": t("x"), "repo-main/B/files/ObjectData/E.arc": t("x"), "repo-main/Loose.lua": t(tools) }) }]);
  expect(r.packs.map((p: any) => [p.name, p.scripts.map((s: any) => s.text), p.files.map((f: any) => f.path)])).toEqual([["A", [coin], []], ["Bee", [tools], ["ObjectData/E.arc"]]]); expect(r.scripts.map((s: any) => s.name)).toEqual(["Loose"]);
  const flat: any = readScripts([{ name: "Cool things.zip", data: zipSync({ "pack.json": t("{}"), "A.lua": t(coin) }) }]); expect(flat.packs[0].name).toBe("Cool things");
});
test("a pack that comes in finds what is here, and comes again as an update", async () => {
  const { s, names } = await open({ "Tools.lua": "return { mine = 1 }\n", "Same.lua": tools, "Q/Shared.lua": tools }), taken = (n: string) => n === "Kinopio";
  const scripts = [{ name: "Lift", text: 'object {}\nlocal t = require("Tools")\n' }, { name: "Tools", text: tools }, { name: "Same", text: tools }, { name: "Shared", text: tools }, { name: "Kinopio", text: coin }], look = (l: any) => l.rows.map((r: any) => [r.name, r.as, r.state]);
  const a: any = meetPack(scripts, s, "P", taken as any); expect(look(a)).toEqual([["Lift", "Lift", "new"], ["Tools", "Tools2", "taken"], ["Same", "Same", "free"], ["Shared", "Shared", "there"], ["Kinopio", "Kinopio2", "taken"]]); expect(a.rows[0].text).toContain('require("Tools2")');
  s.bringPack("P", { version: "1" }, a.rows.filter((r: any) => r.state !== "there"), { gone: a.rows.filter((r: any) => r.state === "free").map((r: any) => r.other) }); expect(names()).toEqual(["P/Kinopio2.lua", "P/Lift.lua", "P/Same.lua", "Q/Shared.lua", "Tools.lua", "P/Tools2.lua"]);
  const b: any = meetPack([{ ...scripts[0], text: `${scripts[0].text}-- 2\n` }, scripts[1], scripts[4]], s, "P", taken as any); expect(look(b)).toEqual([["Lift", "Lift", "changed"], ["Tools", "Tools2", "same"], ["Kinopio", "Kinopio2", "same"]]); expect(b.gone.map((f: any) => f.name)).toEqual(["Same"]);
  s.turn("P", false); s.bringPack("P", { version: "2" }, b.rows, { gone: b.gone }); expect(names()).toEqual(["P/Kinopio2.lua", "P/Lift.lua", "Q/Shared.lua", "Tools.lua", "P/Tools2.lua"]); expect([s.pack("P").info.version, s.pack("P").on]).toEqual(["2", false]);
});

test("a module in C++ brings its models, from a folder and from a .zip", async () => {
  const files: Record<string, string> = { "ModuleInfo.json": '{ "Name": "My Bridge", "Author": "José" }', "source/A.cpp": "// é", "disc/ObjectData/Bridge.arc": "arc", "disc/readme.md": "x", "docs/a.png": "x" }, dir = mkdtempSync(join(tmpdir(), "packs-"));
  try {
    for (const [p, t] of Object.entries(files)) { const at = join(dir, "Bridge", p); mkdirSync(join(at, ".."), { recursive: true }); writeFileSync(at, t); }
    const here: any = (await sources(dir))[0], zip: any = (readScripts([{ name: "dl.zip", data: zipSync(Object.fromEntries(Object.entries(files).map(([p, t]) => [`repo-1/${p}`, strToU8(t)]))) }]) as any).modules[0];
    expect([zip.folder, zip.files, zip.rest]).toEqual(["repo-1", here.files, here.rest]); expect(here.rest).toEqual(["disc"]); expect([here.extra.map((x: any) => [x.path, x.size]), zip.extra.map((x: any) => [x.path, x.data.length])]).toEqual([[["ObjectData/Bridge.arc", 3]], [["ObjectData/Bridge.arc", 3]]]); expect((modulesOf([zip]) as any)[0].extra).toHaveLength(1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test("scripts that change the same place of the game are found", () => {
  const part = (name: string, text: string) => { const r: any = compile(name, `mod {}\n${text}`); expect(r.errors).toEqual([]); return { name, kamek: r.kamek }; }, at = '"kill__9LiveActorFv+0x18"';
  const list = [part("Aa", `kamek.write32(${at}, 1)`), part("Bb", `kamek.write32(${at}, 2)`), part("Cc", 'kamek.write32("kill__9LiveActorFv+0x1C", 2)'), part("Dd", `function onStart() kamek.write32(${at}, 5) end`)]; expect(clashes(list)).toEqual([{ a: "Aa", b: "Bb", places: ["kill__9LiveActorFv+0x18"], objects: [] }]); expect(clashes([{ ...list[0], objects: ["Lift", "Door"] }, { ...list[2], objects: ["Door"] }])).toEqual([{ a: "Aa", b: "Cc", places: [], objects: ["Door"] }]);
  expect(clashes([part("Aa", `kamek.write32(${at}, 1)`), part("Bb", `kamek.write32(${at}, 1)`)])).toEqual([]); expect(clashes([part("Aa", `kamek.call(${at}, "object", function(o) end)`), part("Bb", `kamek.nop(${at})`)])).toHaveLength(1);
});
test("modules that write the same library into the game go together", () => {
  const x = (name: string, from: string[], places: string[], objects: string[] = ["O"]) => ({ m: { name }, r: { with: from, objects, kamek: { touches: places.map((p, i) => ({ how: "call", place: { name: p, offset: 0 }, value: null, line: i })) } } }), { groups, inside } = together([x("A", ["Lib"], ["p"]), x("B", ["Lib"], ["p", "q"]), x("C", [], ["q"]), x("D", ["Lib"], []), x("Lib", [], ["p"], [])]) as any;
  expect(groups.map((g: any) => g.map((y: any) => y.m.name))).toEqual([["A", "B"], ["C"], ["D"]]); expect(inside.map((y: any) => y.m.name)).toEqual(["Lib"]); expect(madeFrom("-- Warp Area, NoJumpArea, from C++.\nmod {}\n")).toEqual(["Warp Area", "NoJumpArea"]); expect(madeFrom("-- Hello.\n")).toBeNull();
});

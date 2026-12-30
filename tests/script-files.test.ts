// Scripts from files and into files: names, zips, what is no source, names that are taken.
import { expect, test } from "bun:test";
import { strToU8, unzipSync, zipSync } from "fflate";
import { isScriptFile, meet, nameFromFile, packScripts, readScripts, renamed, scriptText, usesOf, withNeeded } from "../web/js/core/script-files.js";
import { Scripts } from "../web/js/core/scripts.js";
import { OWN } from "../web/js/data/own-objects.js";

const file = (name: string, text: string) => ({ name, data: strToU8(text) }), read = (...files: any[]) => readScripts(files) as any;

test("a script gets a good name from its file", () => {
  expect(["my lift (2).lua", "C:\\mods\\Lift.lua", "a/b/3 doors.lua", "Città.lua", "end.lua", "è.lua"].map(nameFromFile)).toEqual(["my_lift_2", "Lift", "Script_3_doors", "Citta", "end", "eScript"]);
  expect(nameFromFile(`${"x".repeat(60)}.lua`)).toHaveLength(40); expect([isScriptFile("a.LUA"), isScriptFile("a.zip"), isScriptFile("a.luac"), isScriptFile("lua")]).toEqual([true, true, false, false]);
});
test("only source is taken", () => {
  expect(scriptText(strToU8("\ufeffa = 1\r\nb = 2\r"))).toBe("a = 1\nb = 2\n"); expect(scriptText(new Uint8Array([0x2d, 0x2d, 0xe8]))).toBe("--è"); expect(scriptText(new Uint8Array([0x1b, 0x4c, 0x75, 0x61, 0x54]))).toBeNull();
  const r = read({ name: "x.lua", data: new Uint8Array([0x1b, 0x4c]) }, file("readme.txt", "hello"), file("bad.zip", "not a zip"), { name: "none.zip", data: zipSync({ "a.txt": strToU8("a") }) }); expect(r.scripts).toEqual([]); expect(r.left.map((x: any) => x.from)).toEqual(["x.lua", "readme.txt", "bad.zip", "none.zip"]);
});
test("a zip brings its scripts, and what they ask for keeps working", () => {
  const zip = zipSync({ "pack/my tools.lua": strToU8("return {}"), "pack/Lift.lua": strToU8('local t = require("my tools")\n'), "__MACOSX/pack/Lift.lua": strToU8("x"), "pack/.editor/api.lua": strToU8("---@meta\n"), "./.hidden.lua": strToU8("x"), "../../evil.lua": strToU8("a = 1") });
  const r = read({ name: "pack.zip", data: zip }, file("Lift.lua", "other = 1\n")); expect(r.left).toEqual([]);
  expect(r.scripts.map((s: any) => [s.name, s.text.trim()])).toEqual([["evil", "a = 1"], ["Lift", 'local t = require("my_tools")'], ["my_tools", "return {}"], ["Lift_2", "other = 1"]]);
});
test("one script is a .lua, several are a .zip that can be read again", () => {
  const one: any = packScripts([{ name: "Lift", text: "a = 1" }]); expect([one.name, new TextDecoder().decode(one.data)]).toEqual(["Lift.lua", "a = 1\n"]);
  const list = [{ name: "Lift", text: 'local t = require "Tools"\n-- perché\n' }, { name: "Tools", text: "return {}\n" }], zip: any = packScripts(list); expect(zip.name).toBe("scripts.zip"); expect(Object.keys(unzipSync(zip.data))).toEqual(["Lift.lua", "Tools.lua"]); expect(read(zip).scripts.map(({ name, text }: any) => ({ name, text }))).toEqual(list);
});
test("a script takes along all it uses", () => {
  const all = new Map([["A", 'local b = require("B")'], ["B", "local c = require 'C'\nlocal a = require('A')"], ["C", 'local x = require("Gone")'], ["D", ""]]);
  expect(withNeeded(["A"], all).sort()).toEqual(["A", "B", "C"]); expect(withNeeded(["D"], all)).toEqual(["D"]); expect(usesOf(all.get("C"))).toEqual(["Gone"]);
});
test("names that are taken are noticed, and another name goes into the others too", () => {
  const there = { list: [{ name: "Lift", text: "a = 1\n" }, { name: "Tools", text: "return {}\n" }] }, game = (n: string) => n === "Kinopio";
  const list = (meet as any)([{ name: "lift", text: "a = 2\n" }, { name: "Tools", text: "return {}" }, { name: "Kinopio", text: "" }, { name: "Door", text: 'local t = require("lift")' }], there, game);
  expect(list.map((s: any) => [s.state, s.there, s.free])).toEqual([["other", "Lift", "lift2"], ["same", "Tools", null], ["taken", null, "Kinopio2"], ["new", null, null]]);
  expect(renamed([{ name: "lift", as: "lift2", text: "a = 2\n" }, { name: "Door", as: "Door", text: 'local t = require("lift")' }])).toEqual([{ name: "lift2", text: "a = 2\n" }, { name: "Door", text: 'local t = require("lift2")' }]);
});
test("several scripts come in as one step", async () => {
  const steps: string[] = [], game: any = { id: "smg2", overlay: { home: "m" }, touched: new Set(), disk: { list: async () => [{ path: "Lift.lua", time: 1 }], read: async () => strToU8('object { model = "Coin" }\n') }, edit: (label: string, list: any[], fn: () => void) => { steps.push(label); fn(); list.forEach((x) => x.touch()); } };
  const s: any = game.scripts = await Scripts.open(game); s.bring([{ name: "Lift", text: 'object { model = "Kinopio" }\n' }, { name: "Door", text: 'object { model = "Coin" }\n' }]); expect(steps).toEqual(["Import 2 scripts"]); expect(s.list.map((f: any) => [f.name, f.result.info.options.model])).toEqual([["Door", "Coin"], ["Lift", "Kinopio"]]);
  s.bring([{ name: "One", text: "return {}\n" }]); expect(steps[1]).toBe("Import script One"); s.bring([]); expect(steps).toHaveLength(2); OWN.clear();
});

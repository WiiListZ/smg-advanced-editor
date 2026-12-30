// Mods as one file, the folder they are unpacked into, and what the list of mods says about each.
// Everything here is made up on the spot: nothing comes from the games.
import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { strToU8, unzipSync, zipSync } from "fflate";
import { projectFiles, safeName, unpackMod, writeZip } from "../src/mod-files.ts";
import { describeMod, findOwnMods, galaxiesOf } from "../web/js/core/mod-list.js";

const own = mkdtempSync(join(tmpdir(), "smg-mod-files-")); afterAll(() => rmSync(own, { recursive: true, force: true }));
const put = (dir: string, files: Record<string, string>) => { for (const [n, t] of Object.entries(files)) { mkdirSync(dirname(join(own, dir, n)), { recursive: true }); writeFileSync(join(own, dir, n), t); } return join(own, dir); };
const tree = (dir: string) => (readdirSync(dir, { recursive: true, withFileTypes: true }) as any[]).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(dir.length + 1).replaceAll("\\", "/")).sort();
const MOD = { "mod.json": '{"name":"Moon","game":"smg2"}', "files/StageData/AGalaxy/AGalaxyMap.arc": "map", "scripts/One.lua": "object {}", "saves/GameData.bin": "mine", "before-gle/x.arc": "old", "files/half.arc.tmp": "part" };

test("a packed project comes out as it went in, without saves and leftovers", async () => {
  const from = put("moon", MOD), to = join(own, "out/moon.zip"), size = await writeZip(to, await projectFiles(from, "Moon: walk")); expect(size).toBe(readFileSync(to).length);
  expect(Object.keys(unzipSync(new Uint8Array(readFileSync(to)))).sort()).toEqual(["Moon walk/files/StageData/AGalaxy/AGalaxyMap.arc", "Moon walk/mod.json", "Moon walk/scripts/One.lua"]);
  const back = await unpackMod(new Uint8Array(readFileSync(to)), "moon.zip", join(own, "in")); expect(back.path).toBe(join(own, "in", "Moon walk")); expect(tree(back.path)).toEqual(["files/StageData/AGalaxy/AGalaxyMap.arc", "mod.json", "scripts/One.lua"]); expect(readFileSync(join(back.path, "scripts/One.lua"), "utf8")).toBe("object {}");
  expect((await unpackMod(new Uint8Array(readFileSync(to)), "moon.zip", join(own, "in"))).path).toBe(join(own, "in", "Moon walk 2")); expect(readdirSync(join(own, "out"))).toEqual(["moon.zip"]);
});
test("a zip that fails halfway leaves the older one alone", async () => {
  const to = join(own, "keep.zip"); writeFileSync(to, "older"); await expect(writeZip(to, [{ path: "a", text: "a" }, { path: "b", abs: join(own, "not there") }])).rejects.toThrow(); expect(readFileSync(to, "utf8")).toBe("older"); expect(readdirSync(own).filter((n) => /\.tmp$/.test(n))).toEqual([]);
});
test("folders of the disc are kept, a folder around everything is not", async () => {
  const open = async (name: string, files: Record<string, string>) => { const r = await unpackMod(zipSync(Object.fromEntries(Object.entries(files).map(([n, t]) => [n, strToU8(t)]))), name, join(own, "loose")); return [r.path.slice(join(own, "loose").length + 1), ...tree(r.path)]; };
  expect(await open("Coins.zip", { "StageData/A.arc": "a" })).toEqual(["Coins", "StageData/A.arc"]); expect(await open("Pack.zip", { "Red/riivolution/a.xml": "x", "Red/red/b.arc": "b", "__MACOSX/Red/._b": "junk" })).toEqual(["Red", "red/b.arc", "riivolution/a.xml"]); expect(await open("Two.zip", { "riivolution/a.xml": "x", "red/b.arc": "b" })).toEqual(["Two", "red/b.arc", "riivolution/a.xml"]);
});
test("nothing is written outside the folder, and other files are refused in words", async () => {
  const into = join(own, "bad"), bad = (files: any) => unpackMod(zipSync(files), "bad.zip", into);
  for (const n of ["../out.txt", "a/../../out.txt", "C:/out.txt", "a\\..\\..\\out.txt"]) await expect(bad({ "a/b.txt": strToU8("b"), [n]: strToU8("x") })).rejects.toThrow("unsafe"); expect(existsSync(join(own, "out.txt"))).toBe(false); expect(existsSync(into) ? readdirSync(into) : []).toEqual([]);
  await expect(unpackMod(strToU8("Rar!\x1a\x07\x01\x00"), "x.rar", into)).rejects.toThrow(".rar"); await expect(unpackMod(strToU8("hello"), "x.zip", into)).rejects.toThrow("not a .zip"); await expect(bad({})).rejects.toThrow("empty"); await expect(unpackMod(strToU8("PK\x03\x04 broken"), "x.zip", into)).rejects.toThrow("could not be read");
  expect([safeName('Moon: "walk"?'), safeName("..."), safeName(" a  b. ")]).toEqual(["Moon walk", "Mod", "a b"]);
});

// A disk with made-up files, as the editor sees it.
const disk = (files: Record<string, string>) => ({
  read: async (p: string) => (p in files ? strToU8(files[p]) : null),
  list: async (dir: string, deep = true) => { const inside = Object.keys(files).filter((f) => f.startsWith(`${dir}/`)).map((f) => f.slice(dir.length + 1)); return dir.endsWith("/files") && deep ? inside.map((path) => ({ path, size: files[`${dir}/${path}`].length, time: 5 })) : [...new Set(inside.map((f) => f.split("/")[0]))].map((path) => ({ path, dir: inside.some((f) => f.startsWith(`${path}/`)) })); },
}) as any;
test("the galaxies of a mod are read from the names of its files", () => {
  expect(galaxiesOf(["StageData/RedBlueExGalaxy/RedBlueExGalaxyMap.arc", "stagedata/redblueexgalaxy/redblueexgalaxylight.arc", "StageData/HeavenlyBeachGalaxy.arc", "StageData/SomeZone/SomeZoneMap.arc", "ObjectData/Coin.arc"]).map((n) => n.toLowerCase())).toEqual(["redblueexgalaxy", "heavenlybeachgalaxy"]);
});
test("the list says what a mod holds, or that it is gone", async () => {
  const d = disk({ "C:/m/a/mod.json": "{}", "C:/m/a/files/StageData/MoonWalkGalaxy/MoonWalkGalaxyMap.arc": "1234", "C:/m/a/files/ObjectData/Coin.arc": "12" }), info = { name: "A", game: "smg2", region: "E" };
  expect(await describeMod(d, { path: "C:/m/a", info })).toEqual({ there: true, kind: "changes", files: 2, size: 6, time: 5, galaxies: [{ name: "MoonWalkGalaxy", title: "Moon Walk" }] }); expect((await describeMod(d, { path: "C:/m/a", info }, { titleOf: () => "Moon!" } as any)).galaxies[0].title).toBe("Moon!");
  expect((await describeMod(d, { path: "C:/m/none", info })).there).toBe(false);
});
test("mods copied into the folder by hand are found, others are left alone", async () => {
  const d = disk({ "C:/m/a/mod.json": '{"name":"A","game":"smg2"}', "C:/m/b/mod.json": '{"name":"B","game":"smg1"}', "C:/m/own/mod.json": '{"name":"Mine","game":"smg2","own":true}', "C:/m/other/readme.txt": "x", "C:/m/broken/mod.json": "{", "C:/m/.import/mod.json": '{"name":"C","game":"smg2"}' });
  expect((await findOwnMods(d, "C:\\m\\", ["c:/M/a"] as any)).map((m: any) => m.path)).toEqual(["C:/m/b"]); expect(await findOwnMods(d, "")).toEqual([]);
});

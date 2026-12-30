// Riivolution files, which game a folder holds, folders of models, and what a new model is made of.
// Everything here is made up on the spot: nothing comes from the games.
import { expect, test } from "bun:test";
import { checkMod, fileItem, folderItem, memoryItems, newMod, readMod, renamePatch, writeMod } from "../web/js/core/riivolution-editor.js";
import { detectGame, findObjectData } from "../web/js/core/game.js";
import { listLanguages } from "../web/js/core/names.js";
import { cleanDoc, exportDocs, importDocs } from "../web/js/data/object-docs.js";
import { surfaceFromName } from "../web/js/data/material-names.js";
import { makeCollision, solidParts } from "../web/js/editor/model-import.js";
import { parseKCL } from "../web/js/formats/kcl.js";

const bytes = (s: string) => new TextEncoder().encode(s);
const disk = (files: string[], text: Record<string, string> = {}) => ({
  read: async (p: string) => (p in text ? bytes(text[p]) : null),
  list: async (dir: string) => { const out = new Map<string, any>(); for (const f of [...files, ...Object.keys(text)]) if (f.startsWith(`${dir}/`)) { const [first, ...rest] = f.slice(dir.length + 1).split("/"); out.set(first, { path: first, dir: rest.length > 0 }); } return [...out.values()]; },
}) as any;

const XML = `<?xml version="1.0"?>
<wiidisc version="1" root="/mods" shiftfiles="true">
  <id game="SB4" developer="01"><region type="E"/><region type="P"/></id>
  <network protocol="riifs" address="here"/>
  <options><section name="A &amp; B"><option name="Levels" id="lv" default="1"><choice name="On"><patch id="one" root="/x"><param name="p" value="v"/></patch></choice><choice name="Hard"/></option></section></options>
  <patch id="one" root="/mods/one"><file disc="/a.arc" external="a.arc" create="true"/><folder external="more" recursive="false"/><memory offset="0x80001234" value="60000000" original="4BFFFFF1"/><shift source="/b" destination="/c"/></patch>
</wiidisc>`;
test("an XML of another tool is opened and written back with nothing lost", () => {
  const mod = readMod(XML), again = readMod(writeMod(mod)); expect(again).toEqual(mod);
  expect([mod.game, mod.regions.join(""), mod.sections[0].name, mod.sections[0].options[0].choices.length, mod.patches[0].items.map((i: any) => i.tag).join()]).toEqual(["SB4", "EP", "A & B", 2, "file,folder,memory,shift"]);
  expect(mod.extra[0].el.name).toBe("network"); expect(() => readMod("<other/>")).toThrow("Riivolution");
});
test("a new mod is right as it is, and a patch keeps its choices when its name changes", () => {
  const mod = newMod("Red Coins!", "smg2", { items: [fileItem("StageData\\A.arc"), folderItem("/ObjectData/"), ...memoryItems('<memory offset="0x80001234" value="60000000"/>')], regions: ["E"] } as any);
  expect(checkMod(mod).filter((x: any) => x.level === "error")).toEqual([]); expect(mod.patches[0].items[0].attrs.disc).toBe("/StageData/A.arc"); expect(mod.patches[0].items[1].attrs.disc).toBe("/ObjectData");
  renamePatch(mod, mod.patches[0], "other"); const back = readMod(writeMod(mod)); expect(back.patches[0].attrs.id).toBe("other"); expect(back.sections[0].options[0].choices[0].patches[0].id).toBe("other");
});
test("the game of a folder is known by its disc id, or by its layout without one", async () => {
  const id = async (files: string[], text = {}) => (await detectGame(disk(files, text), "C:/g")).map((g: any) => `${g.id}${g.region}${g.patched ? "+" : ""} ${g.root}`);
  expect(await id(["C:/g/DATA/files/StageData/X/XMap.arc"], { "C:/g/DATA/sys/boot.bin": "SB4E01\0" })).toEqual(["smg2E C:/g/DATA"]);
  expect(await id(["C:/g/files/StageData/X.arc"], { "C:/g/sys/boot.bin": "RMGP01\0" })).toEqual(["smg1P C:/g"]);
  expect(await id(["C:/g/files/StageData/X.arc", "C:/g/files/EuItalian/a.arc"])).toEqual(["smg1P C:/g"]);
  expect(await id(["C:/g/files/StageData/X/XMap.arc", "C:/g/files/LocalizeData/UsEnglish/a.arc"])).toEqual(["smg2E C:/g"]);
  expect(await id(["C:/g/files/StageData/X/XMap.arc"], { "C:/g/sys/boot.bin": "SB3E01\0" })).toEqual(["smg2E+ C:/g"]);
  expect(await id(["C:/g/readme.txt"])).toEqual([]);
});
test("a few loose files are told apart from a whole game, so that a mod is not opened as the game", async () => {
  const whole = async (files: string[], text = {}) => (await detectGame(disk(files, text), "C:/g")).map((g: any) => !!g.whole), all = ["AudioRes", "LayoutData", "LightData", "LocalizeData/UsEnglish", "MapPartsData", "MovieData", "ObjectData", "ParticleData", "StageData/X", "SystemData"].map((n) => `C:/g/files/${n}/a.arc`);
  expect(await whole(["C:/g/files/StageData/X/XMap.arc", "C:/g/files/ObjectData/Coin.arc"])).toEqual([false]);
  expect(await whole(all)).toEqual([true]); expect(await whole(["C:/g/files/StageData/X/XMap.arc"], { "C:/g/sys/boot.bin": "SB4E01\0" })).toEqual([true]);
});
test("folders with models of the game are found, others are not", async () => {
  const d = disk(["C:/g/two/ObjectData/WorldMap01.arc", "C:/g/two/ObjectData/Kuribo.arc", "C:/g/two/ObjectData/Coin.arc", "C:/g/other/ObjectData/MineAlone.arc", "C:/g/other/readme.txt"]);
  expect(await findObjectData(d, "C:\\g\\")).toEqual([{ dir: "C:/g/two/ObjectData", id: "smg2", models: 2 }]);
});
test("notes about objects survive a file, and a wrong file is refused", () => {
  const docs = { MyThing: cleanDoc({ title: "My thing", text: "It does things", group: "=Mine", options: { Obj_arg0: { name: "Speed", text: "How fast", values: [[1, "slow"], [2, "fast"]] } } }) } as any;
  expect(importDocs(exportDocs(docs))).toEqual(docs); expect(() => importDocs("{}")).toThrow();
});
test("the name of a material says what it is", () => {
  expect(surfaceFromName("M_LavaRock01")).toEqual({ Floor_code: 10 }); expect(surfaceFromName("legno_scuro")).toEqual({ Sound_code: 5 }); expect(surfaceFromName("Material.001")).toBeNull();
  expect(surfaceFromName("snow", (f: string) => f === "Sound_code")).toEqual({ Sound_code: 8 });
});
test("each material of a model has its own collision, or none", () => {
  const tri = (y: number) => [0, y, 0, 0, y, 100, 100, y, 0], verts = Float32Array.from([...tri(0), ...tri(50), ...tri(100), 0, 0, 0, 0, 0, 0, 1, 1, 1]), of = [0, 1, 2, 0];
  const s = solidParts(verts, [{ Floor_code: 5 }, null, { Sound_code: 3 }] as any, of as any); expect([...s.flags]).toEqual([0, 1]); expect(s.verts[10]).toBe(100);
  const c = makeCollision(verts, [{ Floor_code: 5 }, null, { Sound_code: 3 }] as any, of as any)!; expect(parseKCL(c.kcl).prisms?.length ?? parseKCL(c.kcl).count).toBeGreaterThan(0); expect(makeCollision(verts, [null] as any)).toBeNull();
});
test("the languages of every region are found in the folders of the text", async () => {
  const all = ["AsTradChinese", "CnSimpChinese", "CnTradChinese", "EuDutch", "EuEnglish", "EuFrench", "EuGerman", "EuItalian", "EuSpanish", "JpJapanese", "KrKorean", "UsEnglish", "UsFrench", "UsSpanish"], list = (names: string[]) => async (dir: string) => (dir === "LocalizeData" ? names.map((path) => ({ path, dir: true })) : []);
  expect(await listLanguages({ id: "smg2", list: list([...all, "Font", "Asteroids"]) } as any)).toEqual(all); expect(await listLanguages({ id: "smg1", list: list(all) } as any)).toEqual([]);
});

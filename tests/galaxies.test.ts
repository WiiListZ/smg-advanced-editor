// Making galaxies: the files of a new one, its place on the maps, its music, and the letters of a world's name.
// All the archives and tables are made up here.
import { expect, test } from "bun:test";
import { buildRARC, parseRARC } from "../web/js/formats/rarc.js";
import { buildBCSV, createTable, newRow, parseBCSV, registerNames, T_FLOAT, T_INT, T_STRING } from "../web/js/formats/bcsv.js";
import { buildBRFNT, lettersOf, parseBRFNT } from "../web/js/formats/brfnt.js";
import { createGalaxy, galaxyProblem, nameFor, starsOf } from "../web/js/core/make-galaxy.js";
import { Music } from "../web/js/core/music.js";

const S = T_STRING, I = T_INT, F = T_FLOAT, table = (fields: [string, number][], rows: any[] = []) => { const t: any = createTable(fields); for (const r of rows) t.rows.push(newRow(t, r)); return t; };
const arc = (root: string, files: Record<string, any>) => buildRARC({ root, compressed: false, keepSync: false, folders: [], files: Object.entries(files).map(([path, t]) => ({ path, data: t instanceof Uint8Array ? t : buildBCSV(t), flags: 0x11, id: 0 })) } as any);
const OBJ: [string, number][] = [["name", S], ["l_id", I], ["Obj_arg0", I], ["SW_A", I], ["pos_x", F], ["pos_y", F], ["dir_z", F], ["scale_x", F]];
registerNames(["OneGalaxy", "NewGalaxy", "PieceZone", "ScenarioNo", "ScenarioName", "PowerStarId", "ZoneName", "WorldNo", "StageName", "BgmIdName", ...OBJ.map(([n]) => n)]);
function game(id: "smg1" | "smg2") {
  const two = id === "smg2", C = two ? "Common" : "common", P = two ? "Placement" : "placement", files = new Map<string, Uint8Array>(), key = (p: string) => p.toLowerCase();
  const maps = { [`jmp/${P}/${C}/ObjInfo`]: table(OBJ, [{ name: "Coin", l_id: 1 }]), [`jmp/${P}/${C}/PlanetObjInfo`]: table(OBJ, [{ name: "GlobalCubeGravity" }]), [`jmp/${two ? "Start" : "start"}/${C}/StartInfo`]: table([["name", S], ["MarioNo", I], ["pos_y", F]], [{ name: "Mario", MarioNo: 0 }, { name: "Mario", MarioNo: 1 }]), [`jmp/${P}/${two ? "LayerA" : "layera"}/ObjInfo`]: table(OBJ, [{ name: "Kuribo" }]) };
  const scenario = { "ZoneList.bcsv": table([["ZoneName", S]], [{ ZoneName: "OneGalaxy" }, { ZoneName: "PieceZone" }]), "ScenarioData.bcsv": table([["ScenarioNo", I], ["ScenarioName", S], ["PowerStarId", I], ["OneGalaxy", I], ["PieceZone", I]], [1, 2].map((n) => ({ ScenarioNo: n, ScenarioName: `s${n}`, PowerStarId: n, OneGalaxy: n, PieceZone: 7 }))), ...(two ? { "GalaxyInfo.bcsv": table([["WorldNo", I]], [{ WorldNo: 1 }]) } : {}) };
  files.set(key(two ? "StageData/OneGalaxy/OneGalaxyMap.arc" : "StageData/OneGalaxy.arc"), arc("Stage", maps)); files.set("stagedata/onegalaxy/onegalaxyscenario.arc", arc("OneGalaxyScenario", scenario)); if (two) files.set("stagedata/onegalaxy/onegalaxydesign.arc", arc("Stage", { "a.bcsv": table([["x", I]]) }));
  const open = (p: string) => { const d = files.get(key(p)); if (!d) return null; const a = parseRARC(d); return { files: a.files, table: (q: string) => parseBCSV(a.files.find((f: any) => f.path === q)!.data) }; };
  return { id, files, open, read: async (p: string) => files.get(key(p)) || null, peek: async (p: string) => open(p), put: async (p: string, d: Uint8Array) => { files.set(key(p), d); } };
}

test("names of galaxies", () => {
  expect([nameFor("Windy Garden Galaxy"), nameFor("Città perduta"), nameFor("7 Seas"), nameFor("  ")]).toEqual(["WindyGardenGalaxy", "CittaPerdutaGalaxy", "SeasGalaxy", ""]);
  expect([galaxyProblem("WindyGalaxy", ["OneGalaxy"]), !!galaxyProblem("oneGALAXY", ["OneGalaxy"]), !!galaxyProblem("Windy", []), !!galaxyProblem("ONEGalaxy", ["OneGalaxy"])]).toEqual([null, true, true, true]);
});
for (const id of ["smg1", "smg2"] as const) test(`a galaxy from nothing: each star only in its own mission (${id})`, async () => {
  const g = game(id), two = id === "smg2"; await createGalaxy(g, "NewGalaxy", { like: "OneGalaxy", empty: true, stars: 3, ground: { planet: "GrassPlanet", sky: "BlueSky", radius: 1000 }, world: two ? 4 : null } as any);
  const map = g.open(two ? "StageData/NewGalaxy/NewGalaxyMap.arc" : "StageData/NewGalaxy.arc")!, sc = g.open("StageData/NewGalaxy/NewGalaxyScenario.arc")!, at = (layer: string, list: string) => map.table(map.files.find((f: any) => f.path.toLowerCase().includes(`/${layer.toLowerCase()}/${list.toLowerCase()}`))!.path).rows;
  expect(at("common", "objinfo").map((r: any) => r.name)).toEqual(["BlueSky", "GrassPlanet"]); expect(["layera", "layerb", "layerc"].map((l) => at(l, "objinfo").map((r: any) => `${r.name}${r.Obj_arg0}`).join())).toEqual(["PowerStar1", "PowerStar2", "PowerStar3"]);
  expect(at("layera", "objinfo")[0].pos_y).toBeGreaterThan(700); expect(at("common", "startinfo").length).toBe(1); expect(at("layera", "startinfo").length).toBe(0); expect(at("common", "planetobjinfo").map((r: any) => r.name)).toEqual(["GlobalPointGravity"]); expect(map.files.some((f: any) => /layerd/i.test(f.path))).toBe(false);
  const rows = sc.table("ScenarioData.bcsv"); expect(rows.rows.map((r: any) => [r.ScenarioNo, r.PowerStarId, r.NewGalaxy])).toEqual([[1, 1, 1], [2, 2, 2], [3, 4, 4]]); expect(rows.fields.some((f: any) => /OneGalaxy|PieceZone/.test(f.name))).toBe(false);
  expect(sc.table("ZoneList.bcsv").rows.map((r: any) => r.ZoneName)).toEqual(["NewGalaxy"]); if (two) expect(sc.table("GalaxyInfo.bcsv").rows[0].WorldNo).toBe(4); expect(await starsOf(g, "NewGalaxy")).toEqual([1, 2, 3]);
});
test("one star needs no layer, and the parts of the galaxy it replaces are emptied", async () => {
  const g = game("smg2"); await createGalaxy(g, "OneGalaxy", { like: "OneGalaxy", empty: true, stars: 1, ground: { planet: "GrassPlanet" } } as any);
  const map = g.open("StageData/OneGalaxy/OneGalaxyMap.arc")!; expect(map.files.every((f: any) => !/layer/i.test(f.path))).toBe(true); expect(map.table("jmp/Placement/Common/ObjInfo").rows.map((r: any) => r.name)).toEqual(["GrassPlanet", "PowerStar"]);
  expect(g.open("StageData/OneGalaxy/OneGalaxyDesign.arc")!.files).toEqual([]); expect(g.open("StageData/OneGalaxy/OneGalaxyScenario.arc")!.table("ScenarioData.bcsv").rows.map((r: any) => r.OneGalaxy)).toEqual([0]);
});
test("a copy keeps everything, under its own name", async () => {
  const g = game("smg2"); await createGalaxy(g, "NewGalaxy", { like: "OneGalaxy", world: 2 } as any); const sc = g.open("StageData/NewGalaxy/NewGalaxyScenario.arc")!;
  expect(sc.table("ScenarioData.bcsv").rows.map((r: any) => [r.NewGalaxy, r.PieceZone])).toEqual([[1, 7], [2, 7]]); expect(sc.table("ZoneList.bcsv").rows.map((r: any) => r.ZoneName)).toEqual(["NewGalaxy", "PieceZone"]); expect(g.open("StageData/NewGalaxy/NewGalaxyMap.arc")!.table("jmp/Placement/LayerA/ObjInfo").rows[0].name).toBe("Kuribo");
});
test("music goes into both tables", () => {
  const m = new Music({ edit: (_l: string, _t: any[], f: () => void) => f() } as any) as any; m.scenario = table([["StageName", S], ["ScenarioNo", I], ["BgmIdName", S]], [{ StageName: "OneGalaxy", ScenarioNo: 0, BgmIdName: "MBGM_A" }]); m.stage = table([["StageName", S], ["ChangeBgmIdName0", S], ["ChangeBgmState0", I]], [{ StageName: "OneGalaxy", ChangeBgmIdName0: "MBGM_B" }]);
  m.choose("NewGalaxy", 0, "MBGM_C"); expect(m.scenario.rows.map((r: any) => r.StageName)).toEqual(["OneGalaxy", "NewGalaxy"]); expect(m.stage.rows.map((r: any) => [r.StageName, r.ChangeBgmState0])).toEqual([["OneGalaxy", 0], ["NewGalaxy", -1]]);
  m.copy("OneGalaxy", "TwoGalaxy"); expect(m.stage.rows.at(-1)).toMatchObject({ StageName: "TwoGalaxy", ChangeBgmIdName0: "MBGM_B" }); expect(m.trackOf("TwoGalaxy").id).toBe("MBGM_A"); m.choose("TwoGalaxy", 0, "MBGM_C"); expect(m.stage.rows.length).toBe(3);
});
test("a font can be given more letters, also taller ones", () => {
  const letter = (code: number, h: number, up: number, shade: number) => { const rgba = new Uint8Array(20 * h * 4); for (let y = 0; y < h; y++) for (let x = 2; x < 12; x++) rgba.set([shade, shade, shade, 255], (y * 20 + x) * 4); return { code, left: -1, glyph: 14, advance: 13, w: 20, h, up, rgba }; };
  const head = new Uint8Array(0x60); head.set([..."RFNT"].map((c) => c.charCodeAt(0))); head[13] = 16; const base: any = { data: head, format: 2, cellW: 20, cellH: 20, baseline: 18, sheetW: 512, sheetH: 256, alterChar: 0, chars: new Map([[65, 0]]) };
  const font: any = parseBRFNT(buildBRFNT(base, new Map([[65, letter(65, 20, 18, 255)]]))); expect([font.cellH, font.baseline, font.sheets]).toEqual([20, 18, 1]);
  const more = lettersOf(font); more.set(121, letter(121, 30, 18, 0) as any); for (let c = 200; c < 520; c++) more.set(c, letter(c, 20, 18, 255) as any); const next: any = parseBRFNT(buildBRFNT(font, more)), out = lettersOf(next) as Map<number, any>;
  expect([next.chars.size, next.cellH, next.baseline]).toEqual([322, 30, 18]); expect(next.sheets).toBeGreaterThan(1); const y = out.get(121), A = out.get(65); expect([y.left, y.glyph, y.advance, y.rgba[(29 * y.w + 5) * 4 + 3], A.rgba[(19 * A.w + 5) * 4], A.rgba[(25 * A.w + 5) * 4 + 3]]).toEqual([-1, 14, 13, 255, 255, 0]);
});

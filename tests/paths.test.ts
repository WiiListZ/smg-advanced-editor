// Paths made from nothing, and the objects that stop the game when they have none to follow.
import { expect, test } from "bun:test";
import { buildRARC } from "../web/js/formats/rarc.js";
import { buildBCSV, createTable, newRow, parseBCSV, registerNames, T_FLOAT, T_INT, T_STRING } from "../web/js/formats/bcsv.js";
import { addPath, firstPath, givePaths, mustFollow, pathless, pathProblems, pathTargets } from "../web/js/core/paths.js";
import { findRepairs, stageRepairs } from "../web/js/core/repairs.js";
import { openStage } from "../web/js/core/stage.js";
import { disk, open } from "./disk";

const S = T_STRING, I = T_INT, F = T_FLOAT, table = (fields: [string, number][], rows: any[] = []) => { const t: any = createTable(fields); for (const r of rows) t.rows.push(newRow(t, r)); return buildBCSV(t); };
const arc = (root: string, files: Record<string, Uint8Array>) => buildRARC({ root, compressed: false, keepSync: false, folders: [], files: Object.entries(files).map(([path, data]) => ({ path, data, flags: 0x11, id: 0 })) } as any);
const fields: [string, number][] = [["name", S], ["l_id", I], ["CommonPath_ID", I], ...["pos", "dir", "scale"].flatMap((n) => ["x", "y", "z"].map((a) => [`${n}_${a}`, F] as [string, number]))]; registerNames([...fields.map((f) => f[0]), "ScenarioNo", "ZoneName", "OneGalaxy"]);
const thing = (name: string, l_id: number, more: any = {}) => ({ name, l_id, CommonPath_ID: -1, scale_x: 1, scale_y: 1, scale_z: 1, ...more });
const game = async (rows: any[], id = "smg2") => { const scenario = arc("Scenario", { "ScenarioData.bcsv": table([["ScenarioNo", I]], [{ ScenarioNo: 1 }]), "ZoneList.bcsv": table([["ZoneName", S]], [{ ZoneName: "OneGalaxy" }]) }), small = id === "smg1", map = arc("Stage", { [small ? "jmp/placement/common/objinfo" : "jmp/Placement/Common/ObjInfo"]: table(fields, rows) });
  const g = await open(disk({ "StageData/OneGalaxy/OneGalaxyScenario.arc": scenario, [small ? "StageData/OneGalaxy.arc" : "StageData/OneGalaxy/OneGalaxyMap.arc"]: map }), id); return { g, stage: await openStage(g, "OneGalaxy") as any }; };

for (const id of ["smg1", "smg2"]) test(`a zone without paths gets its first one (${id})`, async () => {
  const { g, stage } = await game([thing("RailCoin", 1, { pos_x: 100, pos_y: 50, dir_y: 90 })], id), zone = stage.main, doc = zone.archives.Map; expect(zone.items("path")).toHaveLength(0);
  const [p] = givePaths(g, pathless(id, stage.items())) as any[]; expect([p.l_id, p.no, p.type, p.closed, p.usage, p["[88C159FD]"], p.path_arg0]).toEqual([0, 0, "Bezier", "OPEN", "General", 2, -1]); expect(stage.items("object")[0].row.CommonPath_ID).toBe(0);
  const points = zone.pointsOf(p).rows; expect(points.map((r: any) => [r.id, r.pnt0_x, r.pnt0_y, r.pnt0_z, r.pnt2_x, r.point_arg0])).toEqual([[0, 100, 170, 0, 100, -1], [1, 1100, 170, 0, 1100, -1]]);
  doc.flush(); const names = doc.files.map((f: any) => f.path).filter((n: string) => /path/i.test(n)); expect(names).toEqual(id === "smg1" ? ["jmp/path/commonpathinfo", "jmp/path/commonpathpointinfo.0"] : ["jmp/Path/CommonPathInfo", "jmp/Path/CommonPathPointInfo.0"]);
  expect((parseBCSV(doc.files.find((f: any) => /commonpathinfo$/i.test(f.path)).data).rows as any[])[0].usage).toBe("General"); expect(pathProblems(g, stage)).toEqual([]);
  g.history.undo(); expect(stage.items("object")[0].row.CommonPath_ID).toBe(-1); expect((pathProblems(g, stage) as any[])[0].title).toBe("RailCoin has no path"); expect(doc.files.some((f: any) => /path/i.test(f.path))).toBe(false); expect(zone.items("path")).toEqual([]);
  g.history.redo(); expect(stage.items("object")[0].row.CommonPath_ID).toBe(0); expect(zone.items("path").map((i: any) => [i.row.l_id, i.row["[88C159FD]"]])).toEqual([[0, 2]]); expect(zone.pointsOf(zone.items("path")[0].row).rows).toHaveLength(2);
});

test("numbers of new paths are free ones", async () => {
  const { g, stage } = await game([thing("Coin", 1)]), z = stage.main; for (let i = 0; i < 2; i++) g.edit("Add", pathTargets(z), () => addPath(z, [[0, 0, 0], [0, 0, 100], [0, 100, 100]])); g.edit("Add", pathTargets(z), () => addPath(z, [[0, 0, 0]], { l_id: 1, name: "Mine" }));
  expect(z.items("path").map((i: any) => [i.row.l_id, i.row.no, i.row.name, i.row["[88C159FD]"]])).toEqual([[0, 0, "Path 0", 3], [1, 1, "Path 1", 3], [2, 2, "Mine", 1]]);
});

test("the first path suits the thing", () => {
  expect(firstPath(thing("Plant", 1, { pos_y: 10 }))).toEqual([[0, 10, 0], [0, 1010, 0]]); expect(firstPath(thing("SuperSpinDriver", 1))).toEqual([[0, 1500, 3000], [0, 0, 3000]]); expect(firstPath(thing("OceanRing", 1))).toHaveLength(4);
});

test("only what the game needs stops it", async () => {
  const { g, stage } = await game([thing("ElectricRail", 1), thing("Buzz", 2), thing("SpinDriver", 3), thing("Kinopio", 4)]); expect(mustFollow("smg1", "OceanRing")).toBe(true); expect(mustFollow("smg2", "Buzz")).toBe(false); expect(pathless("smg2", stage.items()).map((i: any) => i.row.name)).toEqual(["ElectricRail", "Buzz"]);
  const list = (await stageRepairs(g, stage, { titleOf: (n: string) => n, objectTitle: (n: string) => n })).filter((p: any) => /no path/.test(p.title)); expect(list.map((p: any) => [p.title, p.level, p.stops])).toEqual([["ElectricRail has no path", "error", true], ["Buzz has no path", "warning", false]]);
  await g.put("StageData/OneGalaxy/OneGalaxyMap.arc", await g.read("StageData/OneGalaxy/OneGalaxyMap.arc")); const look = () => findRepairs(g, { galaxies: ["OneGalaxy"], titleOf: () => "One", objectTitle: (n: string) => n }).then((l: any[]) => l.filter((p) => /no path/.test(p.title)));
  const before = await look(); expect(before.map((p) => p.title)).toEqual(["One: ElectricRail has no path"]); await before[0].fix.run(); expect(await look()).toEqual([]);
});

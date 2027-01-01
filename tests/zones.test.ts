// Zones made, copied, added and taken out, with one step to undo each; on tables like those of the game.
import { expect, test } from "bun:test";
import { buildRARC, parseRARC } from "../web/js/formats/rarc.js";
import { buildBCSV, createTable, newRow, parseBCSV, registerNames } from "../web/js/formats/bcsv.js";
import { openStage } from "../web/js/core/stage.js";
import { findProblems } from "../web/js/core/checks.js";
import { freeZoneName, makeZoneOwn, MOST_ZONES, prepareZone, twiceInStar, takeZoneOut, zoneNameFor, zoneProblem, zoneUsers } from "../web/js/core/zones.js";
import { disk, open } from "./disk";

const I = 0, F = 2, S = 6, POS = ["pos_x", "pos_y", "pos_z", "dir_x", "dir_y", "dir_z", "scale_x", "scale_y", "scale_z"].map((n) => [n, F]) as any[];
const table = (cols: any[], rows: any[] = []) => { const t: any = createTable(cols); t.rows = rows.map((r) => newRow(t, r)); return buildBCSV(t); };
const arc = (root: string, files: Record<string, Uint8Array>) => buildRARC({ root, compressed: false, keepSync: true, folders: [], files: Object.entries(files).map(([path, data]) => ({ path, data, flags: 0x11, id: 0 })) } as any);
const OBJ = [["name", S], ["l_id", I], ["Obj_arg0", I], ["SW_APPEAR", I], ...POS];
const map = (root: string, o: { objects?: any[]; layerB?: any[]; zones?: any[]; starts?: any[] }, lower = false) => { const files = { "jmp/Placement/Common/ObjInfo": table(OBJ, o.objects), "jmp/Placement/LayerB/ObjInfo": table(OBJ, o.layerB), "jmp/Placement/Common/StageObjInfo": table([["name", S], ["l_id", I], ...POS], o.zones), "jmp/Placement/Common/PlanetObjInfo": table([...OBJ, ["Range", F], ["Distant", F], ["Priority", I], ["Inverse", I], ["Power", S], ["Gravity_type", S]]), "jmp/Start/Common/StartInfo": table([["name", S], ["MarioNo", I], ...POS], o.starts), "jmp/Path/CommonPathInfo": table([["name", S], ["no", I], ["l_id", I]]), "jmp/List/StageInfo": table([["StageType", S], ["Material", S]], [{ StageType: "Normal", Material: "Normal" }]), "camera/CameraParam.bcam": table([["id", S], ["camtype", S]], [{ id: "c:0000" }, { id: "o:x" }, { id: "s:0000" }, { id: "s:03e7" }]) }; return arc(root, lower ? Object.fromEntries(Object.entries(files).map(([k, v]) => [k.toLowerCase(), v])) : files); };
const scenario = (name: string, zones: string[], rows: any[]) => { registerNames([name, ...zones]); return arc(`${name}Scenario`, { "ZoneList.bcsv": table([["ZoneName", S]], [name, ...zones].map((ZoneName) => ({ ZoneName }))), "ScenarioData.bcsv": table([["ScenarioNo", I], ["ScenarioName", S], ["PowerStarId", I], ["AppearPowerStarObj", S], ["Comet", S], [name, I], ...zones.map((z) => [z, I])], rows) }); };
const game = () => open(disk({
  "StageData/OneGalaxy/OneGalaxyScenario.arc": scenario("OneGalaxy", ["PearZone"], [{ ScenarioNo: 1, PowerStarId: 1, PearZone: 2 }, { ScenarioNo: 2, PowerStarId: 2, PearZone: 0 }]),
  "StageData/OneGalaxy/OneGalaxyMap.arc": map("Stage", { objects: [{ name: "Sun" }], zones: [{ name: "PearZone", l_id: 1, pos_x: 500 }], starts: [{ name: "Mario" }] }),
  "StageData/TwoGalaxy/TwoGalaxyScenario.arc": scenario("TwoGalaxy", ["PearZone", "FigZone"], [{ ScenarioNo: 1, PowerStarId: 1, PearZone: 2, FigZone: 2 }]),
  "StageData/TwoGalaxy/TwoGalaxyMap.arc": map("Stage", { zones: [{ name: "PearZone" }, { name: "FigZone" }], starts: [{ name: "Mario" }] }),
  "StageData/PearZone/PearZoneMap.arc": map("Stage", { objects: [{ name: "Coin", l_id: 3 }], layerB: [{ name: "Kuribo" }] }), "StageData/PearZone/PearZoneLight.arc": arc("Stage", { "csv/PearZoneLight.bcsv": table([["LightID", I], ["AreaLightName", S]]) }),
  "StageData/FigZone/FigZoneMap.arc": map("Stage", { layerB: [{ name: "Coin" }] }),
  "LocalizeData/UsEnglish/MessageData/PearZone.arc": arc("PearZone", { "PearZone.msbt": new Uint8Array([1, 2, 3]) }),
}));
const place = (g: any, stage: any, name: string) => { const t = stage.main.list("zone", "Common").table; g.edit("place", [t], () => t.rows.push(newRow(t, { name, l_id: 9 }))); };
const names = (s: any) => { s.link(); return [...s.zones.keys()]; };

test("a name for the files comes from the title", async () => {
  expect(zoneNameFor("Snowy hill")).toBe("SnowyHillZone"); expect(zoneNameFor("3 little pigs zone")).toBe("LittlePigsZone"); expect(zoneNameFor("  ")).toBe("");
  const g = await game(); expect(await zoneProblem(g, "PearZone")).toContain("already"); expect(await zoneProblem(g, "PEARZone")).toContain("already"); expect(await zoneProblem(g, "NewZone")).toBeNull(); expect(await zoneProblem(g, "Zone")).toBeTruthy(); expect(await freeZoneName(g, "PearZone")).toBe("Pear2Zone");
});
test("an empty zone has the tables of the galaxy, a planet when asked, and no start", async () => {
  const g = await game(), s = await openStage(g, "OneGalaxy", null), job = await prepareZone(g, s, { name: "NewZone", fresh: { planet: "BallPlanet", radius: 700 } });
  expect(names(s)).toEqual(["OneGalaxy", "PearZone"]); g.history.join(() => { job.run(); place(g, s, "NewZone"); });
  expect(names(s)).toEqual(["OneGalaxy", "PearZone", "NewZone"]); const z = s.zones.get("NewZone") as any;
  expect(z.items("object").map((i: any) => i.row.name)).toEqual(["BallPlanet"]); expect(z.items("gravity").length).toBe(1); expect(z.items("start")).toEqual([]); expect(z.items("zone")).toEqual([]); expect(z.cameras.rows.map((r: any) => r.id)).toEqual(["o:x", "s:0000", "s:03e7"]);
  expect(s.scenarios.rows.map((r: any) => r.NewZone)).toEqual([0, 0]); expect(z.instances.length).toBe(1); expect(s.main.items("object").length).toBe(1);
  // one step back, and forward again
  g.history.undo(); expect(names(s)).toEqual(["OneGalaxy", "PearZone"]); expect(s.scenarios.has("NewZone")).toBe(false); expect(g.history.undoStack.length).toBe(0);
  g.history.redo(); expect(names(s)).toContain("NewZone"); expect((s.zones.get("NewZone") as any).items("object").length).toBe(1);
  const done = await g.save(); expect(done).toContain("StageData/NewZone/NewZoneMap.arc"); g.forget(); const again = await openStage(g, "OneGalaxy", null); expect([...again.zones.keys()]).toContain("NewZone"); expect(again.zones.get("NewZone")!.instances[0].loose).toBeFalsy();
  expect((again.zones.get("NewZone") as any).archives.Map.file("jmp/List/StageInfo") && parseBCSV((again.zones.get("NewZone") as any).archives.Map.file("jmp/List/StageInfo").data).rows.length).toBe(1);
  expect((await findProblems(g, again, {} as any)).filter((p: any) => /zone/i.test(p.title))).toEqual([]);
});
test("an empty zone without a planet is empty, and one undone is never written", async () => {
  const g = await game(), s = await openStage(g, "OneGalaxy", null), job = await prepareZone(g, s, { name: "NewZone", fresh: {} }); g.history.join(() => { job.run(); place(g, s, "NewZone"); }); names(s);
  expect((s.zones.get("NewZone") as any).items()).toEqual([]); g.history.undo(); await g.save(); expect(g.disk.has("StageData/NewZone/NewZoneMap.arc")).toBe(false);
});
test("a copy takes along its parts, its words and the layers it shows", async () => {
  const g = await game(), s = await openStage(g, "OneGalaxy", null), job = await prepareZone(g, s, { name: "AppleZone", like: "PearZone" }); g.history.join(() => { job.run(); place(g, s, "AppleZone"); }); names(s);
  expect(s.scenarios.rows.map((r: any) => r.AppleZone)).toEqual([2, 0]); const a = s.zones.get("AppleZone") as any, p = s.zones.get("PearZone") as any; expect(a.items("object").length).toBe(2); expect(a.lights).toBeTruthy();
  g.edit("x", [a.items("object")[0].table], () => { a.items("object")[0].row.name = "Changed"; }); expect(p.items("object")[0].row.name).toBe("Coin");
  const done = await g.save(); expect(done.toSorted()).toEqual(["LocalizeData/UsEnglish/MessageData/AppleZone.arc", "StageData/AppleZone/AppleZoneLight.arc", "StageData/AppleZone/AppleZoneMap.arc", "StageData/OneGalaxy/OneGalaxyMap.arc", "StageData/OneGalaxy/OneGalaxyScenario.arc"]);
  const words = parseRARC(await g.read("LocalizeData/UsEnglish/MessageData/AppleZone.arc")); expect(words.files.map((f: any) => f.path)).toEqual(["AppleZone.msbt"]); expect(words.root).toBe("AppleZone");
});
test("a zone of the game is added with the layers it shows elsewhere, and taken out again", async () => {
  const g = await game(), s = await openStage(g, "OneGalaxy", null); expect((await zoneUsers(g)).get("pearzone")!.map((u: any) => u.galaxy)).toEqual(["OneGalaxy", "TwoGalaxy"]);
  const job = await prepareZone(g, s, { name: "FigZone" }); g.history.join(() => { job.run(); place(g, s, "FigZone"); }); expect(names(s)).toContain("FigZone"); expect(s.scenarios.rows.map((r: any) => r.FigZone)).toEqual([2, 2]); await expect(prepareZone(g, s, { name: "FigZone" })).rejects.toThrow("already");
  takeZoneOut(g, s, "FigZone", "Take out"); expect(names(s)).not.toContain("FigZone"); expect(s.scenarios.has("FigZone")).toBe(false); expect(s.items("zone").length).toBe(1); g.history.undo(); expect(names(s)).toContain("FigZone"); expect(s.scenarios.rows[0].FigZone).toBe(2); expect(s.items("zone").length).toBe(2);
});
test("a zone made this galaxy's own leaves the others alone", async () => {
  const g = await game(), s = await openStage(g, "OneGalaxy", null); await makeZoneOwn(g, s, "PearZone", "Pear2Zone", "Own"); expect(names(s)).toEqual(["OneGalaxy", "Pear2Zone"]); expect(s.scenarios.rows.map((r: any) => r.Pear2Zone)).toEqual([2, 0]); expect(s.items("zone").map((i: any) => [i.row.name, i.row.pos_x])).toEqual([["Pear2Zone", 500]]);
  await g.save(); g.forget(); const two = await openStage(g, "TwoGalaxy", null); expect([...two.zones.keys()]).toEqual(["TwoGalaxy", "PearZone", "FigZone"]); const one = await openStage(g, "OneGalaxy", null); expect([...one.zones.keys()]).toEqual(["OneGalaxy", "Pear2Zone"]); expect(one.scenarios.has("PearZone")).toBe(false);
});
test("a zone stands in one place of a star", async () => {
  const g = await game(), s = await openStage(g, "OneGalaxy", null); expect(twiceInStar(s)).toEqual([]); place(g, s, "PearZone"); names(s); expect(twiceInStar(s).map((z: any) => [z.name, z.places.length])).toEqual([["PearZone", 2]]);
  expect((await findProblems(g, s, {} as any)).some((p: any) => /2 places of the same star/.test(p.title))).toBe(true);
});
test("there is room for 24 zones", async () => {
  const g = await game(), s = await openStage(g, "OneGalaxy", null); g.edit("fill", [s.zoneList], () => { while (s.zoneList.rows.length < MOST_ZONES) s.zoneList.rows.push({ ZoneName: `X${s.zoneList.rows.length}Zone` }); });
  await expect(prepareZone(g, s, { name: "NewZone", fresh: {} })).rejects.toThrow("24"); g.edit("one more", [s.zoneList], () => s.zoneList.rows.push({ ZoneName: "Y1Zone" })); expect((await findProblems(g, s, {} as any)).some((p: any) => p.title === "There are 25 zones")).toBe(true);
});

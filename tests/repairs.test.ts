// What would stop the game and the editor puts right: copies of objects that look for the files of the first one,
// galaxies without names, and the star list of the engine. Everything here is made up.
import { expect, test } from "bun:test";
import { buildRARC, parseRARC } from "../web/js/formats/rarc.js";
import { buildBCSV, createTable, newRow, parseBCSV, registerNames, T_INT, T_STRING } from "../web/js/formats/bcsv.js";
import { buildMSBT, parseText } from "../web/js/formats/text.js";
import { copyObject, strayTables } from "../web/js/core/new-model.js";
import { setObjectCollision } from "../web/js/core/object-collision.js";
import { lostNames, nameGalaxy, sceneOf } from "../web/js/core/make-galaxy.js";
import { closeBook, fillNames, findRepairs, stageRepairs } from "../web/js/core/repairs.js";
import { SYSTEM, unlist } from "../web/js/core/gle.js";
import { openStage } from "../web/js/core/stage.js";
import { disk, open } from "./disk";

const S = T_STRING, I = T_INT, table = (fields: [string, number][], rows: any[] = []) => { const t: any = createTable(fields); for (const r of rows) t.rows.push(newRow(t, r)); return buildBCSV(t); };
const arc = (root: string, files: Record<string, Uint8Array>) => buildRARC({ root, compressed: false, keepSync: false, folders: [], files: Object.entries(files).map(([path, data]) => ({ path, data, flags: 0x11, id: 0 })) } as any);
registerNames(["InitFunction", "Data", "CollisionName", "SensorName", "ActorAnimName", "BckName", "PlanetName", "LowFlag", "ModelName", "ClassName", "GalaxyName", "PageNumber", "ScenarioNo", "ZoneName", "Type", "Param00Int"]);
const some = Uint8Array.of(1, 2, 3, 4), header = new Uint8Array(0x20); header.set(new TextEncoder().encode("MsgStdBn")); header[0x0f] = 2;
const msbt = (words: Record<string, string>) => buildMSBT({ header, groups: 101, sections: ["LBL1", "TXT2"].map((magic) => ({ magic, bytes: new Uint8Array(0), head: new Uint8Array(8) })), messages: Object.entries(words).map(([name, text]) => ({ name, text })) } as any);
const system = (galaxies: Record<string, string>, stars: Record<string, string>) => arc("SystemMessage", { "GalaxyName.msbt": msbt(galaxies), "GalaxyNameShort.msbt": msbt({ GalaxyNameShort_OneGalaxy: "One" }), "ScenarioName.msbt": msbt(stars) });
const scenario = (stars: number[]) => arc("Scenario", { "ScenarioData.bcsv": table([["ScenarioNo", I]], stars.map((ScenarioNo) => ({ ScenarioNo }))), "ZoneList.bcsv": table([["ZoneName", S]]) });
const planet = (name: string, asks = name) => arc(name, { [`${name}.bdl`]: some, [`${name}.kcl`]: some, [`${name}.pa`]: some, [`${name}.bck`]: some, "Wait.bck": some, "ActorInfo/InitActor.bcsv": table([["InitFunction", S], ["Data", S]], [{ InitFunction: "Model", Data: asks }, { InitFunction: "Effect", Data: asks }, { InitFunction: "Executor", Data: "Planet" }]), "ActorInfo/InitCollision.bcsv": table([["CollisionName", S], ["SensorName", S]], [{ CollisionName: asks }]), "ActorInfo/ActorAnimCtrl.bcsv": table([["ActorAnimName", S], ["BckName", S]], [{ ActorAnimName: asks }, { ActorAnimName: "Wait", BckName: "Wait" }]) });
const L = "LocalizeData", game = () => ({
  "ObjectData/GrassBall.arc": planet("GrassBall"), "ObjectData/Walker.arc": planet("Walker"),
  "ObjectData/PlanetMapDataTable.arc": arc("PlanetMapDataTable", { "PlanetMapDataTable.bcsv": table([["PlanetName", S], ["LowFlag", I]], [{ PlanetName: "GrassBall" }]) }), "ObjectData/ProductMapObjDataTable.arc": arc("ProductMapObjDataTable", { "ProductMapObjDataTable.bcsv": table([["ModelName", S], ["ClassName", S]]) }),
  // The French names are in another order, and one is only there: the languages do not match.
  [`${L}/UsEnglish/MessageData/SystemMessage.arc`]: system({ GalaxyName_OneGalaxy: "One" }, { ScenarioName_OneGalaxy1: "First", ScenarioName_OneGalaxy2: "Second" }), [`${L}/UsFrench/MessageData/SystemMessage.arc`]: system({ GalaxyName_Other: "?", GalaxyName_OneGalaxy: "Une" }, { ScenarioName_OneGalaxy1: "Un", ScenarioName_OneGalaxy2: "Deux" }),
  "StageData/OneGalaxy/OneGalaxyScenario.arc": scenario([1, 2]), "StageData/ShipGalaxy/ShipGalaxyScenario.arc": scenario([1]),
} as Record<string, Uint8Array>);
const rowsOf = (doc: any, name: string) => parseBCSV(doc.files.find((f: any) => f.path.endsWith(name)).data).rows as any[], own = async (more: Record<string, Uint8Array>, base = game()) => { const g = await open(disk(base)); for (const [p, d] of Object.entries(more)) await g.put(p, d); return g; };
const scene = (name: string, ...stars: number[]) => sceneOf({ id: "smg2" }, name, stars.map((ScenarioNo) => ({ ScenarioNo }))) as any;
const words = { titleOf: (n: string) => n.replace("Galaxy", ""), objectTitle: (n: string) => n }, titles = (list: any[]) => list.map((p) => [p.title, !!p.stops]);

test("the tables of a copy name the files of the copy, and its effects stay those of the first", async () => {
  const g = await open(disk(game())); await copyObject(g, "GrassBall", "GrassBallOwn"); await g.save(); const doc = await g.archive("ObjectData/GrassBallOwn.arc");
  expect(rowsOf(doc, "InitActor.bcsv").map((r) => r.Data)).toEqual(["GrassBallOwn", "GrassBall", "Planet"]); expect(rowsOf(doc, "InitCollision.bcsv")[0].CollisionName).toBe("GrassBallOwn"); expect(rowsOf(doc, "ActorAnimCtrl.bcsv")).toEqual([{ ActorAnimName: "GrassBallOwn", BckName: "" }, { ActorAnimName: "Wait", BckName: "Wait" }]);
  expect(doc.files.map((f: any) => f.path).filter((p: string) => !/bcsv/.test(p))).toEqual(["GrassBallOwn.bdl", "GrassBallOwn.kcl", "GrassBallOwn.pa", "GrassBallOwn.bck", "Wait.bck"]); expect(strayTables(doc.files, "GrassBallOwn")).toBeNull();
  expect(rowsOf(await g.archive("ObjectData/GrassBall.arc"), "InitCollision.bcsv")[0].CollisionName).toBe("GrassBall");
  // Walker has code of its own, that starts its animation by the name of Walker.
  await copyObject(g, "Walker", "WalkerOwn"); expect((await g.archive("ObjectData/WalkerOwn.arc")).files.map((f: any) => f.path).filter((p: string) => /\.bck$/.test(p))).toEqual(["WalkerOwn.bck", "Wait.bck", "Walker.bck"]);
});
test("a copy without collision does not look for one", async () => {
  const g = await open(disk(game())); await setObjectCollision(g, "GrassBall", null, { to: "GrassBallOwn", label: "No collision" } as any); const doc = await g.archive("ObjectData/GrassBallOwn.arc");
  expect(doc.files.some((f: any) => /\.kcl$|InitCollision/.test(f.path))).toBe(false); expect(strayTables(doc.files, "GrassBallOwn")).toBeNull(); expect(rowsOf(doc, "InitActor.bcsv").length).toBe(3);
});
test("copies made before are found and mended", async () => {
  const g = await own({ "ObjectData/GrassBallOwn.arc": planet("GrassBallOwn", "GrassBall"), "ObjectData/Mine.arc": planet("Mine") }), look = () => findRepairs(g, { ...words, galaxies: [] } as any), list: any[] = await look();
  expect(titles(list)).toEqual([["GrassBallOwn looks for a collision that is not there", true]]); await list[0].fix.run(); expect(await look()).toEqual([]); await g.save(); expect(await look()).toEqual([]);
  const doc = await g.archive("ObjectData/GrassBallOwn.arc"); expect([rowsOf(doc, "InitActor.bcsv")[0].Data, rowsOf(doc, "InitActor.bcsv")[1].Data, rowsOf(doc, "InitCollision.bcsv")[0].CollisionName]).toEqual(["GrassBallOwn", "GrassBall", "GrassBallOwn"]); g.history.undo(); expect((await look()).length).toBe(1);
});
test("a new galaxy has its names in every language, also where the languages differ", async () => {
  const g = await open(disk(game())), read = async (l: string, f: string) => Object.fromEntries((parseText(parseRARC(await g.read(`${L}/${l}/MessageData/SystemMessage.arc`)).files.find((x: any) => x.path === f)!.data) as any).messages.map((m: any) => [m.name, m.text]));
  await nameGalaxy(g, "UsEnglish", "HubGalaxy", "My hub", [""]); expect(g.history.undoStack.length).toBe(1); await g.save(); for (const l of ["UsEnglish", "UsFrench"]) { expect((await read(l, "GalaxyName.msbt")).GalaxyName_HubGalaxy).toBe("My hub"); expect((await read(l, "ScenarioName.msbt")).ScenarioName_HubGalaxy1).toBe(""); }
  expect((await lostNames(g, [scene("HubGalaxy", 1), scene("OneGalaxy", 1, 2)])).size).toBe(0);
});
test("galaxies and stars without a name are found and named", async () => {
  const g = await own({ "StageData/NewGalaxy/NewGalaxyScenario.arc": scenario([1]), "StageData/OneGalaxy/OneGalaxyScenario.arc": scenario([1, 2, 3]), "StageData/ShipGalaxy/ShipGalaxyScenario.arc": scenario([1]) }), look = () => findRepairs(g, { ...words, galaxies: ["NewGalaxy", "OneGalaxy", "ShipGalaxy"] } as any), list: any[] = await look();
  // The ship has no name on the disc either: the game does not ask for it.
  expect(titles(list)).toEqual([["2 galaxies have names missing", true]]); expect(list[0].text).toStartWith("New, One. "); const lost: any = await lostNames(g, [scene("OneGalaxy", 1, 2, 3)]); expect([lost.get("OneGalaxy").title, lost.get("OneGalaxy").stars.map((s: any) => s.no)]).toEqual([false, [3]]);
  await list[0].fix.run(); expect(await look()).toEqual([]); expect(g.history.undoStack.length).toBe(1); const names = (await g.archive(`${L}/UsFrench/MessageData/SystemMessage.arc`)).text("ScenarioName.msbt").messages.map((m: any) => m.text); expect(names).toEqual(["Un", "Deux", "Star 1", "Star 3"]);
  g.history.undo(); await fillNames(g, "OneGalaxy", words); expect(titles(await look())).toEqual([["New has names missing", true]]);
});
test("green stars share their names in the game, and have one each with the engine", async () => {
  const star = (ScenarioNo: number, PowerStarType = "Normal", more = {}) => ({ ScenarioNo, PowerStarType, PowerStarId: 1 << (ScenarioNo - 1), ...more }), six = [1, 2, 3].map((n) => star(n)).concat([4, 5, 6].map((n) => star(n, "Green"))), two = { id: "smg2" }, keys = (rows: any[], engine = false) => (sceneOf(two, "OneGalaxy", rows, [], engine).stars as any[]).map((s) => s.key.replace("ScenarioName_", ""));
  expect(keys(six)).toEqual(["OneGalaxy1", "OneGalaxy2", "OneGalaxy3", "GreenStar1", "GreenStar2", "GreenStar3"]); expect(keys(six, true).at(-1)).toBe("OneGalaxy6");
  // Without star 3 the half of all the stars is another one, and the last green star asks for a name that is not there.
  const five = six.filter((s) => s.ScenarioNo !== 3); expect(keys(five).slice(2)).toEqual(["GreenStar2", "GreenStar3", "GreenStar4"]);
  const base = game(); for (const l of ["UsEnglish", "UsFrench"]) base[`${L}/${l}/MessageData/SystemMessage.arc`] = system({ GalaxyName_OneGalaxy: "One" }, { ScenarioName_OneGalaxy1: "a", ScenarioName_OneGalaxy2: "b", ScenarioName_OneGalaxy3: "c", ...Object.fromEntries([1, 2, 3].map((n) => [`ScenarioName_GreenStar${n}`, l === "UsFrench" ? `Étoile verte ${n}` : `Green Star ${n}`])) });
  const g = await open(disk(base)), read = async (name: string) => (await g.archive(`${L}/UsFrench/MessageData/SystemMessage.arc`)).text("ScenarioName.msbt").messages.find((m: any) => m.name === name)?.text; let done = false;
  await fillNames(g, "OneGalaxy", { ...words, rows: six }); expect(g.history.undoStack.length).toBe(0); await fillNames(g, "OneGalaxy", { ...words, rows: five, also: () => { done = true; } } as any); expect([done, await read("ScenarioName_GreenStar4")]).toEqual([true, "Étoile verte 3"]);
  await fillNames(g, "OneGalaxy", { ...words, engine: true, rows: [1, 2, 3].map((n) => star(n)).concat([star(4, "Seeker", { PowerStarColor: 2 }), star(5, "Seeker", { PowerStarColor: 1 })]) }); expect([await read("ScenarioName_OneGalaxy4"), await read("ScenarioName_OneGalaxy5")]).toEqual(["Étoile verte 1", "Star 5"]);
});
test("the storybook goes from a copy, and stays in the prologue", async () => {
  const T: [string, number][] = [["name", 6], ["Obj_arg0", 0]], tbl = (f: [string, number][], rows: any[]) => { const t: any = createTable(f); for (const r of rows) t.rows.push(newRow(t, r)); return buildBCSV(t); };
  const arc = (root: string, files: Record<string, Uint8Array>) => buildRARC({ root, compressed: false, keepSync: false, folders: [], files: Object.entries(files).map(([path, data]) => ({ path, data, flags: 0x11, id: 0 })) } as any); registerNames(["TaleZone", "CopyGalaxy", "PeachCastleGalaxy", "ZoneName", "ScenarioNo", "name"]);
  const galaxy = (n: string) => ({ [`StageData/${n}/${n}Scenario.arc`]: arc("Scenario", { "ZoneList.bcsv": tbl([["ZoneName", 6]], [{ ZoneName: n }, { ZoneName: "TaleZone" }]), "ScenarioData.bcsv": tbl([["ScenarioNo", 0], [n, 0], ["TaleZone", 0]], [{ ScenarioNo: 1, TaleZone: 1 }]) }), [`StageData/${n}/${n}Map.arc`]: arc("Stage", { "jmp/Placement/Common/StageObjInfo": tbl(T, [{ name: "TaleZone" }]) }) });
  const game = await open(disk({ ...galaxy("PeachCastleGalaxy"), "StageData/TaleZone/TaleZoneMap.arc": arc("Stage", { "jmp/Placement/LayerA/ObjInfo": tbl(T, [{ name: "OpeningDemoObj" }, { name: "Coin" }]) }) })); for (const [p, d] of Object.entries(galaxy("CopyGalaxy"))) await game.put(p, d);
  const names = async (g: string) => (await openStage(game, g)).items().map((i: any) => i.row.name).sort(); expect(await closeBook(game, await openStage(game, "PeachCastleGalaxy"))).toBe(0); expect(await closeBook(game, await openStage(game, "CopyGalaxy"))).toBe(1);
  expect(await names("CopyGalaxy")).toEqual(["Coin", "CopyTaleZone"]); expect(await names("PeachCastleGalaxy")).toEqual(["Coin", "OpeningDemoObj", "TaleZone"]);
  const copy = await openStage(game, "CopyGalaxy") as any; expect(copy.scenarios.rows[0].CopyTaleZone).toBe(1); expect(copy.zoneList.rows[1].ZoneName).toBe("CopyTaleZone"); await game.save(); expect(await names("CopyGalaxy")).toEqual(["Coin", "CopyTaleZone"]);
});
test("the open galaxy says what concerns it", async () => {
  const g = await own({ "ObjectData/GrassBallOwn.arc": planet("GrassBallOwn", "GrassBall"), "ObjectData/OtherOwn.arc": planet("OtherOwn", "GrassBall") }), item = (name: string) => ({ row: { name } }), stage = { name: "OneGalaxy", zones: new Map(), scenarios: { rows: [{ ScenarioNo: 1 }, { ScenarioNo: 4 }] }, items: (k: string) => (k === "object" ? [item("Coin"), item("GrassBallOwn")] : []) };
  const list: any[] = await stageRepairs(g, stage, words as any); expect(titles(list)).toEqual([["One has no name for star 4", true], ["GrassBallOwn looks for a collision that is not there", true]]); expect(list[1].items.map((i: any) => i.row.name)).toEqual(["GrassBallOwn"]);
  expect(await stageRepairs(g, { ...stage, name: "ShipGalaxy", scenarios: { rows: [{ ScenarioNo: 1 }] }, items: () => [] }, words as any)).toEqual([]);
  // The engine asks for the names of every galaxy it knows.
  expect(titles(await stageRepairs(g, { ...stage, name: "ShipGalaxy", scenarios: { rows: [{ ScenarioNo: 1 }] }, items: () => [] }, { ...words, engine: true } as any))).toEqual([["Ship has names missing", true]]);
});
test("a galaxy that goes leaves the star list", async () => {
  const g = await own({ [SYSTEM]: arc("SystemDataTable", { "GalaxyOrderList.bcsv": table([["GalaxyName", S], ["PageNumber", I]], [{ GalaxyName: "OneGalaxy", PageNumber: 1 }, { GalaxyName: "GoneGalaxy", PageNumber: 1 }]) }) });
  expect(await unlist(g, ["gonegalaxy"])).toBe(1); expect((await g.archive(SYSTEM)).table("GalaxyOrderList.bcsv").rows.map((r: any) => r.GalaxyName)).toEqual(["OneGalaxy"]); expect(await unlist(g, ["GoneGalaxy"])).toBe(0);
});

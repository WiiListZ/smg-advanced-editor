// A galaxy of the original game taken over by Galaxy Level Engine: its rules, what is placed in it, its share of the
// memory, and its stars, which all need an object. All the archives and tables are made up here.
import { expect, test } from "bun:test";
import { buildRARC } from "../web/js/formats/rarc.js";
import { buildBCSV, createTable, newRow, parseBCSV, registerNames, T_FLOAT, T_INT, T_STRING } from "../web/js/formats/bcsv.js";
import { engineFits, fitObjects, prepareStage } from "../web/js/core/engine-objects.js";
import { codePlaces, isGleGalaxy, mendLines, rulesOf, zoneTable } from "../web/js/core/gle.js";
import { memoryProblems, roomProblems, shareMemory } from "../web/js/core/memory.js";
import { openStage } from "../web/js/core/stage.js";
import { allStarProblems, lostStars, placeStars } from "../web/js/core/star-places.js";
import { removeStar } from "../web/js/core/star-remove.js";
import { disk, open } from "./disk";

const S = T_STRING, I = T_INT, F = T_FLOAT, table = (fields: [string, number][], rows: any[] = []) => { const t: any = createTable(fields); for (const r of rows) t.rows.push(newRow(t, r)); return buildBCSV(t); };
const arc = (root: string, files: Record<string, Uint8Array>) => buildRARC({ root, compressed: false, keepSync: false, folders: [], files: Object.entries(files).map(([path, data]) => ({ path, data, flags: 0x11, id: 0 })) } as any);
const ARGS = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => `Obj_arg${n}`), SW = ["SW_APPEAR", "SW_DEAD", "SW_A", "SW_B", "SW_AWAKE"], OBJ: [string, number][] = [["name", S], ["l_id", I], ...[...ARGS, ...SW, "MessageId", "DemoGroupId"].map((n) => [n, I] as [string, number]), ...["pos_x", "pos_y", "pos_z", "dir_y"].map((n) => [n, F] as [string, number])];
registerNames(["ScenarioNo", "ScenarioName", "PowerStarId", "PowerStarType", "AppearPowerStarObj", "Comet", "ZoneName", "WorldNo", "GalaxyName", "FileCacheSize", "ValueName", "Value", "ModelName", "ClassName", "PositionX", "MarioNo", ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => `Pos${n}`), ...OBJ.map(([n]) => n)]);
const obj = (name: string, more: any = {}) => ({ ...Object.fromEntries([...ARGS, ...SW, "MessageId", "DemoGroupId"].map((n) => [n, -1])), name, ...more }), star = (no: number, more = {}) => obj("PowerStar", { Obj_arg0: no, ...more });
/** stars: [PowerStarId, layers] of each mission. */
const galaxy = (name: string, objects: any[], stars: [number, number][] = [[1, 0]]) => ({
  [`StageData/${name}/${name}Scenario.arc`]: arc("Scenario", { "ZoneList.bcsv": table([["ZoneName", S]], [{ ZoneName: name }]), "GalaxyInfo.bcsv": table([["WorldNo", I]], [{ WorldNo: 1 }]), "ScenarioData.bcsv": table([["ScenarioNo", I], ["ScenarioName", S], ["PowerStarId", I], ["PowerStarType", S], ["AppearPowerStarObj", S], ["Comet", S], [name, I]], stars.map(([PowerStarId, layers], i) => ({ ScenarioNo: i + 1, PowerStarId, PowerStarType: "Normal", [name]: layers }))) }),
  [`StageData/${name}/${name}Map.arc`]: arc("Stage", { "jmp/Placement/Common/ObjInfo": table(OBJ, objects.filter((o) => !o.layer)), "jmp/Placement/LayerA/ObjInfo": table(OBJ, objects.filter((o) => o.layer)), "jmp/Start/Common/StartInfo": table([["name", S], ["MarioNo", I], ["pos_x", F], ["pos_y", F], ["pos_z", F], ["dir_y", F]], [{ name: "Mario", pos_y: 100 }]) }),
});
const sizes: [string, number][] = [["GalaxyName", S], ["FileCacheSize", I]], system = (rows: any[]) => ({ "ObjectData/SystemDataTable.arc": arc("SystemDataTable", { "HeapSizeExcept.bcsv": table(sizes, rows), "GameEventValueTable.bcsv": table([["ValueName", S], ["Value", I]]) }) });
const make = async (files: Record<string, Uint8Array>, name: string) => { const game = await open(disk(files)); return { game, stage: (await openStage(game, name)) as any }; }, byName = (stage: any, re: RegExp) => stage.items("object").filter((i: any) => re.test(i.row.name)).map((i: any) => i.row);

test("the rules the original has by the name of a galaxy are written down", () => {
  expect(rulesOf("peachcastlegalaxy").map((r: any) => [r.ScenarioNo, r.StoryLayout])).toEqual([[1, 1], [2, 1], [3, 1]]); expect(rulesOf("SomeNewGalaxy")).toEqual([]);
  // The engine takes one row for a star, so that of a single star has what goes for all too.
  expect(rulesOf("JungleGliderGalaxy")).toEqual([{ ScenarioNo: -1, RaceId: 1 }, { ScenarioNo: 1, RaceId: 1, RaceTutorial: 1 }]);
});
test("a galaxy that is taken over gets what the engine wants from its objects", async () => {
  const name = "WhiteSnowGalaxy", rows = Array.from({ length: 20 }, (_, i) => Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`Pos${n}`, i === 19 ? -1 : 0]))), skating = { "ActorInfo/PositionList.bcsv": table([["PositionX", F]], Array(9).fill({})), "ActorInfo/Sequence.bcsv": table([0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`Pos${n}`, I]), rows) };
  const { game, stage } = await make({ ...galaxy(name, [obj("MameMuimuiScorer"), star(1), star(3), obj("TicoFatCoin", { Obj_arg1: 30 }), obj("WorldMapSyncSky"), obj("WorldMapAccessPanel"), obj("ItemRoomDoor"), obj("StaffRollDemoObj"), ...Array(9).fill(obj("Tico", { DemoGroupId: 0 })), obj("Tico")], [[5, 0], [2, 0], [4, 0]]), ...system([]), "ObjectData/MameMuimuiScorer.arc": arc("MameMuimuiScorer", skating) }, name);
  await prepareStage(game, stage); expect(isGleGalaxy(stage)).toBe(true); expect(zoneTable(stage.main, "ScenarioSettings").rows.map((r: any) => [r.ScenarioNo, r.PlayAttackMan])).toEqual([[3, 1]]);
  // The game is played for star 3, which lies beside it, also when it is seen in star 1.
  expect(byName(stage, /Muimui/).map((r: any) => [r.name, r.Obj_arg2, r.Obj_arg7])).toEqual([["MameMuimuiScorer", 1, 3]]); expect(byName(stage, /TicoFat/)[0].Obj_arg0).toBe(0); expect(byName(stage, /Sky|Panel|Door/).map((r: any) => r.name)).toEqual(["WorldMap01Sky"]);
  expect(byName(stage, /^Tico$/).map((r: any) => r.MessageId)).toEqual([...Array(9).fill(-2), -1]); const credits = byName(stage, /StaffRoll/)[0], check = byName(stage, /ScenarioSwitch/)[0]; expect(credits.SW_APPEAR).toBeGreaterThanOrEqual(0); expect([check.SW_A, check.Obj_arg0, zoneTable(stage.main, "ScenarioSwitch").rows.length]).toEqual([credits.SW_APPEAR, 0, 1]);
  const made = await game.archive("ObjectData/MameMuimuiScorerLv1.arc"), read = (n: string) => parseBCSV(made.files.find((f: any) => f.path.endsWith(n)).data).rows as any[]; expect(made.arc.root).toBe("MameMuimuiScorerLv1"); expect([0, 5, 9, 13, 19].map((i) => read("Sequence.bcsv")[i].Time)).toEqual([180, 150, 120, 60, 13]);
  expect([1, 2, 3, 4].map((n) => read("RemapList.bcsv").map((r) => r[`Pattern${n}`]).join(""))).toEqual(["012345678", "630741852", "876543210", "258147036"]);
  expect(await engineFits(game, stage)).toEqual([]); expect(await fitObjects(game, stage)).toBe(0);
});
test("what does not suit the engine is found and put right", async () => {
  const { game, stage } = await make({ ...galaxy("OneGalaxy", [star(1), obj("TogepinScorer"), obj("StoryBookAreaText")]), ...system([]) }, "OneGalaxy"); await prepareStage(game, stage); byName(stage, /Togepin/)[0].Obj_arg7 = -1;
  const list = await engineFits(game, stage); expect(list.map((p: any) => [p.title, !!p.stops])).toEqual([["The bowling game does not know its star", false], ["The storybook is not allowed here", true], ["This is not a score mission", false]]);
  for (const p of list) await p.fix.run(); expect(byName(stage, /Togepin/)[0].Obj_arg7).toBe(1); expect(await engineFits(game, stage)).toEqual([]);
});
test("the hook of the Queen Bee is put where it belongs, once", () => {
  const bad = '<memory offset="0x8034BF18" value="4BF7B850" />', lines = mendLines(codePlaces(null, { patches: bad })); expect(lines.length).toBe(4); expect(lines[0]).toContain('offset="0x8034BF18" value="7FE3FB78"');
  expect(mendLines(codePlaces(null, { patches: [bad, ...lines].join("\n") }))).toEqual([]); expect(mendLines(new Set())).toEqual([]);
});
test("every star that a mission gives needs its object", async () => {
  const { game, stage } = await make(galaxy("OneGalaxy", [star(1), star(-1, { layer: 1 })], [[1, 0], [2, 1], [4, 0]]), "OneGalaxy"); expect(lostStars(stage, game)).toEqual([{ scene: 2, no: 2 }, { scene: 3, no: 3 }]);
  placeStars(game, stage); expect(lostStars(stage, game)).toEqual([]); expect(byName(stage, /Star/).map((r: any) => r.Obj_arg0).sort()).toEqual([1, 2, 3]); game.history.undo(); expect(lostStars(stage, game).length).toBe(2);
  await game.put("StageData/OneGalaxy/OneGalaxyMap.arc", await game.read("StageData/OneGalaxy/OneGalaxyMap.arc")); const all = () => allStarProblems(game, { galaxies: ["OneGalaxy"], titleOf: (n: string) => n }); const [p] = await all(); expect(p.stops).toBe(true); await p.fix.run(); expect(await all()).toEqual([]);
});
test("the stars know their zones whoever reads them first", async () => {
  // Its name is not known yet as the table is made: the column goes by its number.
  const stars: any = createTable([["ScenarioNo", I], ["FarGalaxy", I], ["NeverSeenZone", I]]); expect(stars.fields[2].name).not.toBe("NeverSeenZone"); stars.rows.push({ ...newRow(stars), [stars.fields[2].name]: 5 });
  const zoned = { "StageData/FarGalaxy/FarGalaxyScenario.arc": arc("Scenario", { "ZoneList.bcsv": table([["ZoneName", S]], [{ ZoneName: "FarGalaxy" }, { ZoneName: "NeverSeenZone" }]), "ScenarioData.bcsv": buildBCSV(stars) }) };
  const game = await open(disk(zoned)), sc = await game.archive("StageData/FarGalaxy/FarGalaxyScenario.arc"); expect(sc.table("ScenarioData.bcsv").rows[0].NeverSeenZone).toBe(5);
});
test("a new galaxy under an old name does not need the memory of the old one", async () => {
  const files = { ...galaxy("BigGalaxy", [star(1)]), ...system([{ GalaxyName: "BigGalaxy", FileCacheSize: 1000 }]) }, { game } = await make(files, "BigGalaxy"); await game.put("StageData/BigGalaxy/BigGalaxyScenario.arc", await game.read("StageData/BigGalaxy/BigGalaxyScenario.arc"));
  await shareMemory(game, [["BigGalaxy", ""]]); expect(await memoryProblems(game, { galaxies: ["BigGalaxy"], titleOf: (n: string) => n })).toEqual([]);
});
test("a star that goes leaves no gap", async () => {
  const { game, stage } = await make(galaxy("OneGalaxy", [star(1), star(2), star(3)], [[1, 0], [6, 0], [4, 0]]), "OneGalaxy"); await removeStar(game, stage, 2);
  expect(stage.scenarios.rows.map((r: any) => [r.ScenarioNo, r.PowerStarId])).toEqual([[1, 1], [2, 2]]); expect(byName(stage, /PowerStar/).map((r: any) => r.Obj_arg0)).toEqual([1, 2]); game.history.undo(); expect(stage.scenarios.rows.length).toBe(3);
});
test("a copy takes along the share of the memory, and with the engine there is more of it", async () => {
  const { game } = await make({ ...galaxy("BigGalaxy", [star(1)]), ...system([{ GalaxyName: "BigGalaxy", FileCacheSize: 1000 }]) }, "BigGalaxy"), rows = async () => (await game.archive("ObjectData/SystemDataTable.arc")).table("HeapSizeExcept.bcsv").rows.map((r: any) => [r.GalaxyName, r.FileCacheSize]);
  await shareMemory(game, [["CopyGalaxy", "BigGalaxy"], ["PlainGalaxy", ""]]); expect(await rows()).toEqual([["BigGalaxy", 1000], ["CopyGalaxy", 1000]]); await shareMemory(game, [["CopyGalaxy", null]]); expect(await rows()).toEqual([["BigGalaxy", 1000]]);
  await shareMemory(game, [["BigGalaxy", null], ["NewGalaxy", ""]], { engine: true }); expect(await rows()).toEqual([["BigGalaxy", 1000 + 0x800000], ["NewGalaxy", 0xb80000 + 0x800000]]); expect(await memoryProblems(game, { galaxies: ["BigGalaxy"], titleOf: (n: string) => n, engine: true })).toEqual([]);
});
test("models that do not fit get more memory, as far as there is any", async () => {
  // HoneyBeeVillageGalaxy takes 7.1 MB of its 11.5 in the game, and can have 12.9 (see memory-use.js).
  const name = "HoneyBeeVillageGalaxy", big = (mb: number) => arc("Big", { "Big.bmd": new Uint8Array(mb * 1048576) }), names = { titleOf: (n: string) => n, objectTitle: (n: string) => n };
  const { game, stage } = await make({ ...galaxy(name, [star(1)], [[1, 0], [2, 1]]), ...system([]), "ObjectData/One.arc": big(3), "ObjectData/Two.arc": big(2), "ObjectData/Three.arc": big(3) }, name), rows = (await game.archive(`StageData/${name}/${name}Map.arc`)).table("jmp/Placement/Common/ObjInfo"), put = (n: string) => game.edit("Add", [rows], () => { rows.rows.push(newRow(rows, obj(n))); });
  const look = () => roomProblems(game, stage, names) as Promise<any[]>, share = async () => (await game.archive("ObjectData/SystemDataTable.arc")).table("HeapSizeExcept.bcsv").rows.map((r: any) => [r.GalaxyName, r.FileCacheSize / 1024]);
  expect(await look()).toEqual([]); put("One"); put("One"); expect(await look()).toEqual([]); put("Two"); let [p] = await look(); expect([p.title, p.stops]).toEqual([`${name} needs more memory for its models`, true]); await p.fix.run(); expect(await look()).toEqual([]);
  const [[who, kb]] = await share(); expect(who).toBe(name); expect(kb).toBeGreaterThan(7300 + 5 * 1024 + 200); expect(kb).toBeLessThan(13300);
  put("Three"); [p] = await look(); expect(p.fix).toBeUndefined(); expect(p.title).toContain("more models than fit"); expect(p.text).toContain("One (3 MB)"); expect(p.items.length).toBe(4); game.history.undo(); expect(await look()).toEqual([]); game.history.undo(); game.history.undo(); expect(await share()).toEqual([]);
});

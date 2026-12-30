// What the preview of a cutscene shows at a frame: who is there, where, in which animation, and the camera.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { History } from "../web/js/core/history.js";
import { Cutscene, createCutscene } from "../web/js/core/cutscenes.js";
import { parseBCSV } from "../web/js/formats/bcsv.js";
import { likelyAnimation, rehearse, stateAt, wholeScene } from "../web/js/core/cutscene-play.js";
import { cameraPose, fovOf, spiralNumber, spiralTime } from "../web/js/core/cameras.js";
import { actionKind, actionNumber } from "../web/js/data/cutscene-words.js";
import { sceneCast } from "../web/js/data/scene-casts.js";

const anims = (o: Record<string, number>, loops: string[] = []) => new Map(Object.entries(o).map(([name, frames]) => [name.toLowerCase(), { name, frames, loop: loops.includes(name) }]));
const cut = (game: string, sheet: string, tables: any): any => new (Cutscene as any)({ id: game }, { sheet }, { files: [], table: (p: string) => { const k = /(SubPart|Time|Player|Camera|Action|Sound|Wipe)\.bcsv$/i.exec(p)![1].toLowerCase(); return tables[k] ? { rows: tables[k], touch() {} } : null; } });
const actor = (id: number, name: string, a: Map<string, any>) => ({ id, castId: -1, named: (n: string) => n === name, anims: a });
const time = [{ PartName: "one", TotalStep: 100, SuspendFlag: 0 }, { PartName: "two", TotalStep: 200, SuspendFlag: 0 }];

test("the two games number the actions differently", () => {
  expect([actionNumber("smg1", "appear"), actionNumber("smg2", "appear"), actionNumber("smg1", "only"), actionNumber("smg2", "only")]).toEqual([0, 1, 11, 0]);
  expect([actionKind("smg1", 8), actionKind("smg2", 8), actionKind("smg1", 16), actionKind("smg2", 16)]).toEqual(["talk", "hide", null, "book"]);
});
test("an animation that is named starts with its part and stays in its last picture", () => {
  const a = anims({ Open: 50, Wait: 60 }, ["Wait"]), r: any = rehearse(cut("smg2", "Gate", { time, action: [{ PartName: "two", CastName: "gate", CastID: -1, ActionType: 0, PosName: "place", AnimName: "Open" }] }), { game: "smg2", actors: [actor(1, "gate", a)] } as any), cues = r.actors.get(1);
  expect(stateAt(cues, 50, a)).toMatchObject({ there: true, anim: null, place: null }); expect(stateAt(cues, 100, a)).toMatchObject({ place: "place", anim: { name: "open", from: 100 } }); expect(stateAt(cues, 290, a).anim).toMatchObject({ name: "open" });
});
test("who appears later is not there before, unless there is something to do by then", () => {
  const row = (part: string, kind: string, more = {}) => ({ PartName: part, CastName: "toad", CastID: -1, ActionType: actionNumber("smg1", kind), PosName: "", AnimName: "", ...more }), play = (action: any[]) => (rehearse(cut("smg1", "Talk", { time, action }), { game: "smg1", actors: [actor(1, "toad", new Map())] } as any) as any).actors.get(1);
  const later = play([row("two", "appear")]); expect([stateAt(later, 0).there, stateAt(later, 100).there]).toEqual([false, true]);
  const both = play([row("one", "only", { PosName: "here" }), row("two", "appear")]); expect(stateAt(both, 0)).toMatchObject({ there: true, place: "here" });
  const goes = play([row("two", "leave")]); expect([stateAt(goes, 99).there, stateAt(goes, 100).there]).toEqual([true, false]);
  const hidden = play([row("two", "show")]); expect([stateAt(hidden, 0).shown, stateAt(hidden, 120).shown]).toEqual([false, true]);
  const talk = play([row("one", "talk")]); expect([stateAt(talk, 50).talks, stateAt(talk, 100).talks]).toEqual([true, false]);
});
test("an animation made for the whole scene goes on under guesses", () => {
  const a = anims({ DemoGateOpen: 300, Appear: 20, Wait: 60 }, ["Wait"]); expect(wholeScene(a, { sheet: "GateOpen", total: 300 })).toEqual({ name: "demogateopen", from: 0 }); expect(wholeScene(a, { sheet: "Other", total: 900 })).toBeNull(); expect(wholeScene(a, { sheet: "Other", total: 900, known: "appear" })).toEqual({ name: "appear", from: 0 });
  const r: any = rehearse(cut("smg2", "GateOpen", { time, action: [{ PartName: "two", CastName: "gate", CastID: -1, ActionType: 1, PosName: "", AnimName: "" }], player: [{ PartName: "one", PosName: "stand", BckName: "Wait", Visible: 1 }, { PartName: "two", PosName: "", BckName: "", Visible: 0 }] }), { game: "smg2", actors: [actor(1, "gate", a)], mario: anims({ Wait: 60 }, ["Wait"]) } as any);
  expect(stateAt(r.actors.get(1), 150, a).anim).toMatchObject({ name: "demogateopen", whole: true }); expect(stateAt(r.mario, 10)).toMatchObject({ shown: true, place: "stand", anim: { name: "wait" } }); expect(stateAt(r.mario, 100).shown).toBe(false);
});
test("an action of the object's own code is guessed from the words of its part", () => {
  expect(likelyAnimation(anims({ Open: 60, Close: 60, Wait: 1 }), { part: "The gate closes" })).toBe("close"); expect(likelyAnimation(anims({ Appear: 30 }), { kind: "appear" })).toBe("appear"); expect(likelyAnimation(anims({ Run: 30, Walk: 30, Wait: 1 }), { part: "Something" })).toBeNull();
});
test("scenes acted by the game's own code are known", () => {
  const jr: any = sceneCast("smg2", { sheet: "KoopaJrRobotDemo", zone: "" }), off: any = sceneCast("smg2", { sheet: "marioFacePlanetTakeOff", zone: "X" }), eggs: any = sceneCast("smg2", { sheet: "FirstMeetYoshi", zone: "" }), film: any = sceneCast("smg1", { sheet: "GrandStarReturn2", zone: "" });
  expect(jr.who.find((w: any) => w.model === "KoopaJr").on).toEqual({ model: "KoopaJrRobotPod", joint: "KoopaJrPos" }); expect(off.alone).toBe(true); expect(eggs.gone).toEqual(["YoshiEgg"]); expect(eggs.who.map((w: any) => w.model)).toEqual(["Yoshi", "YoshiEggBreak"]); expect(film.film).toEqual({ file: "DemoAstroReturn", name: "demoastroreturn2", from: 650, to: Infinity });
  const ship: any = sceneCast("smg1", { sheet: "KoopaJrAppearTripod", zone: null }); expect(ship.who.find((w: any) => w.model === "KoopaJr").on).toEqual({ model: "KoopaJrShip", joint: "obj", off: [135, 188, 0, 90] }); expect(ship.film).toEqual({ file: "KoopaJrShip", name: "koopajrentrytripoddemo", from: 0, to: 500 });
  expect((sceneCast("smg2", { sheet: "Opening", zone: "KoopaLv3BattleZone" }) as any).anim).toBe("demokoopavs3opening"); expect(sceneCast("smg2", { sheet: "Opening", zone: "Elsewhere" })).toBeNull();
});
test("the spiral camera goes from its first place to its last", () => {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), row = { camtype: "CAM_TYPE_SPIRAL_DEMO", num1: spiralNumber(10, 110), num2: 0, "wpoint.X": 0, "wpoint.Y": 100, "wpoint.Z": 1000, "axis.X": Math.PI, "axis.Y": 300, "axis.Z": 2000 }, at = (time?: number) => (cameraPose as any)(row, { zone: new THREE.Matrix4(), mario: V(0, 0, 0), up: V(0, 1, 0), front: V(0, 0, 1), time }).eye.toArray().map(Math.round).map((n: number) => n + 0);
  expect(spiralTime(row)).toEqual({ start: 10, end: 110 }); expect(at(0)).toEqual([0, 100, 1000]); expect(at(60)).toEqual([1500, 200, 0]); expect(at()).toEqual([0, 300, -2000]); expect(at(500)).toEqual(at(110));
});
test("a camera has its own field of view only with the flag", () => { expect([fovOf({ fovy: 60 }), fovOf({ fovy: 60, "flag.nofovy": 0 }), fovOf({ fovy: 60, "flag.nofovy": 1 }), fovOf({ "flag.nofovy": 1 })]).toEqual([45, 45, 60, 45]); });
test("parts and events can be duplicated, and a new scene begins with the parts of its kind", () => {
  const makeDoc = () => {
    const files: any[] = [], tables = new Map<string, any>();
    return {
      files,
      setFile(path: string, data: Uint8Array) { files.push({ path, data }); tables.set(path.toLowerCase(), { ...parseBCSV(data), touch() {} }); },
      table(path: string) { return tables.get(path.toLowerCase()) || null; },
    };
  };
  const dlg = createCutscene({ id: "smg2" }, makeDoc(), "MyTalk", null, "blank"); expect(dlg.rows("time")).toEqual([]);
  dlg.addPart(0, 60).PartName = "Start"; dlg.addPart(1, 120).PartName = "Talk"; expect(dlg.rows("time").map((r: any) => r.PartName)).toEqual(["Start", "Talk"]); expect(dlg.rows("wipe").length).toBe(0); // Nothing closes the picture.
  dlg.add("action", { PartName: "Talk", ActionType: 1 }); dlg.add("camera", { PartName: "Talk" });

  const talkPart = dlg.layout().parts[1];
  const copy = dlg.duplicatePart(talkPart);
  expect(dlg.rows("time").length).toBe(3);
  expect(copy.PartName).toBe("Talk 1");
  expect(dlg.rows("action").filter((r: any) => r.PartName === "Talk 1").length).toBe(1);
  expect(dlg.rows("camera").filter((r: any) => r.PartName === "Talk 1").length).toBe(1);

  const evCopy = dlg.duplicateEvent("action", dlg.rows("action")[0]);
  expect(dlg.rows("action").length).toBe(3);
  expect(evCopy.PartName).toBe("Talk");

  const show = createCutscene({ id: "smg1" }, makeDoc(), "MyShot");
  expect(show.rows("time").map((r: any) => [r.PartName, r.TotalStep])).toEqual([["Start", 180]]);
});
test("work done in several steps can become one step to undo", () => {
  const table = (rows: number[]) => ({ rows, snapshot() { return [...this.rows]; }, restore(s: number[]) { this.rows = [...s]; }, touch() {} }), a = table([1]), b = table([]), h = new History(() => {});
  h.edit("before", [a], () => a.rows.push(2)); const from = h.top; h.edit("one", [a], () => a.rows.push(3)); h.edit("two", [b], () => b.rows.push(4)); h.edit("three", [a, b], () => { a.rows.push(5); b.rows.push(6); }); h.fold(from, "New scene");
  expect(h.undoStack.map((s: any) => s.label)).toEqual(["before", "New scene"]); h.undo(); expect([a.rows, b.rows]).toEqual([[1, 2], []]); h.redo(); expect([a.rows, b.rows]).toEqual([[1, 2, 3, 5], [4, 6]]); h.undo(); h.undo(); expect(a.rows).toEqual([1]);
});
test("events can be placed and moved to any frame with automatic SubPart creation, camera renaming and cleanup", () => {
  const makeDoc = () => {
    const files: any[] = [], tables = new Map<string, any>();
    return {
      files,
      setFile(path: string, data: Uint8Array) { files.push({ path, data }); tables.set(path.toLowerCase(), { ...parseBCSV(data), touch() {} }); },
      table(path: string) { return tables.get(path.toLowerCase()) || null; },
    };
  };
  const c = createCutscene({ id: "smg2" }, makeDoc(), "FreeTime"); c.rows("time")[0].PartName = "Part1"; c.rows("time")[0].TotalStep = 120;
  c.addPart(1, 180, "Part2"); // Part1: 0..120, Part2: 120..300

  // At exact start of Part1 -> attaches directly to Part1 without creating any SubPart.
  expect(c.partForFrame(0)).toBe("Part1");
  expect(c.rows("subpart").length).toBe(0);

  // Mid-part (frame 45) -> creates Sub1 automatically.
  const camPart = c.partForFrame(45);
  expect(camPart).toBe("Sub1");
  expect(c.rows("subpart").length).toBe(1);
  const camRow = c.add("camera", { PartName: camPart });
  const cameras = { rows: [{ id: `e:FreeTime[${camPart}]` }], touch() {} };

  // Moving that camera inside Part2 (frame 150) shifts Sub1 in place, keeping its zone camera ID intact.
  c.moveEventToFrame("camera", camRow, 150, cameras, "FreeTime");
  expect(c.rows("subpart").length).toBe(1);
  expect(c.rows("subpart")[0]).toMatchObject({ SubPartName: "Sub1", MainPartName: "Part2", MainPartStep: 30 });
  expect(cameras.rows[0].id).toBe("e:FreeTime[Sub1]");

  // Moving it to exact start of Part2 (frame 120) reattaches to Part2, renames its zone camera, and prunes unused Sub1.
  c.moveEventToFrame("camera", camRow, 120, cameras, "FreeTime");
  expect(camRow.PartName).toBe("Part2");
  expect(cameras.rows[0].id).toBe("e:FreeTime[Part2]");
  expect(c.rows("subpart").length).toBe(0);

  // Placing a sound mid-Part2 and then deleting it prunes its auto-created SubPart too.
  const sndRow = c.add("sound", { PartName: c.partForFrame(200), SystemSe: "SE_SY_ITEM_GET" });
  expect(c.rows("subpart").length).toBe(1);
  expect(c.eventsInPart(c.layout().parts[1]).map((e: any) => [e.kind, e.start])).toEqual([["camera", 120], ["sound", 200]]);
  c.remove("sound", sndRow);
  expect(c.rows("subpart").length).toBe(0);
});
test("clips can be resized on every track, moved between parts, and reset to match their part", () => {
  const makeDoc = () => {
    const files: any[] = [], tables = new Map<string, any>();
    return {
      files,
      setFile(path: string, data: Uint8Array) { files.push({ path, data }); tables.set(path.toLowerCase(), { ...parseBCSV(data), touch() {} }); },
      table(path: string) { return tables.get(path.toLowerCase()) || null; },
    };
  };
  const c = createCutscene({ id: "smg2" }, makeDoc(), "ResizeDemo"); c.rows("time")[0].PartName = "Part1"; c.rows("time")[0].TotalStep = 120;
  c.addPart(1, 180, "Part2"); // Part1: 0..120, Part2: 120..300

  const act1 = c.add("action", { PartName: "Part1" });
  const act2 = c.add("action", { PartName: "Part1" });
  const wipe = c.add("wipe", { PartName: "Part1", WipeType: 1, WipeFrame: 60 });
  const canm = c.add("camera", { PartName: "Part1", AnimCameraName: "Intro.canm", AnimCameraStartFrame: 10, AnimCameraEndFrame: 70 });

  // Resizing act1 creates an exclusive SubPart without affecting sibling act2 on Part1.
  c.resizeEvent("action", act1, 45);
  expect(act1.PartName).toBe("Sub1");
  expect(act2.PartName).toBe("Part1");
  expect(c.rows("subpart")).toEqual([{ SubPartName: "Sub1", SubPartTotalStep: 45, MainPartName: "Part1", MainPartStep: 0 }]);
  expect(c.events("action").map((e: any) => e.length)).toEqual([45, 120]);

  // Moving act1 to Part2 preserves its custom 45-frame length even at offset 0.
  c.moveEventToPart("action", act1, "Part2");
  expect(act1.PartName).toBe("Sub1");
  expect(c.rows("subpart")[0]).toMatchObject({ MainPartName: "Part2", MainPartStep: 0, SubPartTotalStep: 45 });

  // Resetting act1 back to match Part2 collapses it onto Part2 and prunes Sub1.
  c.resetEventLength("action", act1);
  expect(act1.PartName).toBe("Part2");
  expect(c.rows("subpart").length).toBe(0);

  // Moving a clip that directly follows Part1 into Part2 attaches directly to Part2 with no SubPart.
  c.moveEventToPart("action", act2, "Part2");
  expect(act2.PartName).toBe("Part2");
  expect(c.rows("subpart").length).toBe(0);

  // Resizing a wipe updates WipeFrame; moving it mid-part and back to offset 0 prunes its SubPart.
  c.resizeEvent("wipe", wipe, 30);
  expect(wipe.WipeFrame).toBe(30);
  c.moveEventToFrame("wipe", wipe, 40);
  expect(c.rows("subpart").length).toBe(1);
  c.moveEventToFrame("wipe", wipe, 0);
  expect(wipe.PartName).toBe("Part1");
  expect(c.rows("subpart").length).toBe(0);

  // A flight lasts as long as its part: another length gives it a part of its own, and the frames it takes to come in and out stay.
  expect(c.events("camera")[0].length).toBe(120);
  c.resizeEvent("camera", canm, 90);
  expect(canm).toMatchObject({ PartName: "Sub1", AnimCameraStartFrame: 10, AnimCameraEndFrame: 70 });
  expect(c.events("camera")[0].length).toBe(90);
});

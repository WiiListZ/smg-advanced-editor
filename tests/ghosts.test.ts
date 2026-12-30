// Recorded players: the two kinds of files, what is made of a try played in Dolphin, and where it goes.
import { expect, test } from "bun:test";
import { Game } from "../web/js/core/game.js";
import { animOf, bootScript, dropGhost, framesOf, ghostArchive, ghostsOf, gstOf, lastButton, lengthOf, nameHash, nearestFrame, openGhosts, padOf, putGhost, recordings, unfit, usualPart, wayOf } from "../web/js/core/ghosts.js";
import { ghostFile, ghostPath, packReading, PAD_SIZE, readGst, readPad, readSave, writeGst, writePad, writeSave } from "../web/js/formats/ghost.js";
import { compile } from "../web/js/lua/compile.js";

const frame = (x: number, more = {}): any => ({ pos: [x, 40, -80], rot: [0, 0, 0], scale: [1, 1, 1], name: "Wait", hash: 0, frame: 0, rate: 1, tracks: [1, 0, 0, 0], ...more });
/** A .pad of so many frames, with the buttons held in some of them: three readings a frame, as in the game. */
function pad(frames: number, held: Record<number, number> = {}) {
  let was = new Uint8Array(PAD_SIZE); const all = Array.from({ length: frames }, (_, n) => { const now = new Uint8Array(PAD_SIZE); now[3] = held[n] || 0; const parts = [packReading(was, now), packReading(now, now), packReading(now, now)]; was = now; return { count: 3, data: new Uint8Array(parts.flatMap((p) => [...p])) }; });
  return writePad({ head: null, save: writeSave([{ name: "FLG1", mark: 7, data: new Uint8Array([1, 2, 3, 4]) }]), frames: all } as any);
}
/** A try as the recorder hands it over: Mario goes 8 units a frame up to `stop`, and stands still from there. */
function take(frames: number, stop = frames, more = {}) {
  const seen = new Float32Array(frames * 15), anim = new Int32Array(frames * 2); for (let i = 0; i < frames; i++) seen.set([Math.min(i, stop) * 8, 0, 0, 0, 90, 0, 1, 1, 1, i, 1, 1, 0, 0, 0], i * 15);
  return { seen, anim, anims: ["=Wait"], pad: pad(frames), scenario: 1, start: 0, zone: 0, arrival: false, luigi: false, ...more } as any;
}

test("a recorded run is read back as it was written", () => {
  const run = [frame(0), frame(8), frame(8, { rot: [0, 90, 0], name: "", hash: nameHash("Jump"), frame: 2 }), frame(400000, { name: "", hash: nameHash("Jump"), frame: 3, tracks: [0.5, 0.25, 0, 0], scale: [2, 2, 2] }), frame(12, { rate: 0.5, name: "Wait", begins: true })], file = writeGst(run), back: any[] = readGst(file);
  expect(file.length % 32).toBe(0); expect(back.map((f) => f.pos[0])).toEqual([0, 8, 8, 400000, 12]); expect(back[2].rot).toEqual([0, 90, 0]); expect([back[2].hash, back[2].name, back[4].name]).toEqual([nameHash("Jump"), "", "Wait"]);
  expect([back[3].tracks, back[3].scale, back[4].rate]).toEqual([[0.5, 0.25, 0, 0], [2, 2, 2], 0.5]); expect(back.map((f) => f.begins)).toEqual([true, false, true, false, true]); expect(writeGst(back)).toEqual(file);
  const long = writeGst(Array.from({ length: 700 }, (_, i) => frame(i * 4))); expect(readGst(long).length).toBe(700); expect(readGst(long).at(-1)!.pos[0]).toBe(699 * 4); const first = writeGst(run, 1); expect(readGst(first, 1).map((f) => f.pos[0])).toEqual([0, 8, 8, 400000, 12]);
});
test("a recording of the controller is read back as it was written", () => {
  const file = pad(300, { 5: 8, 6: 8, 120: 4 }), p = readPad(file); expect(file.length % 32).toBe(0); expect(p.frames.length).toBe(300); expect(writePad(p)).toEqual(file); expect(readSave(p.save)).toEqual([{ name: "FLG1", mark: 7, data: new Uint8Array([1, 2, 3, 4]) }]);
  expect(lastButton(file)).toBe(120); expect(lastButton(pad(20))).toBe(0); expect(() => readPad(new Uint8Array(100))).toThrow("not a recording"); expect([lengthOf("tips", file), lengthOf("tips", new Uint8Array(9)), lengthOf("luigi", writeGst([frame(0)])), lengthOf("luigi", new Uint8Array(64))]).toEqual([300, 0, 1, 0]);
});
test("the files are known by their names", () => {
  for (const [kind, n, path] of [["luigi", 3, "gst/GhostAttackGhostData03.gst"], ["jibberjay", 2, "gst/PichanRacerRaceData002.gst"], ["tips", 0, "pad/Dreamer0.pad"]] as const) { expect(ghostPath(kind, n)).toBe(path); expect(ghostFile(`/Stage/${path}`)).toEqual({ kind, number: n }); }
  expect(ghostFile("gst/Other.gst")).toBeNull();
});
test("a try becomes both files, and only the wanted part of it", () => {
  const t = take(200, 100), run = readGst(gstOf(t, 10, 60)); expect(run.length).toBe(50); expect([run[0].pos[0], run[49].pos[0], run[0].rot[1], run[0].name]).toEqual([80, 59 * 8, 90, "Wait"]); expect(framesOf(t).length).toBe(200);
  expect(lengthOf("tips", padOf(t, 120))).toBe(120); expect(lengthOf("tips", padOf(t))).toBe(200); expect(() => padOf({ ...t, pad: null })).toThrow("no save data");
  // A frame read a moment too early has the place of the one before: it goes back in between.
  const late = take(20); late.seen[10 * 15] = late.seen[9 * 15]; expect(wayOf(late)[10][0]).toBe(80); const still = take(20, 5); expect(wayOf(still)[10][0]).toBe(40);
});
test("the part that is proposed ends where Mario stops, not before his last button", () => {
  const f = framesOf(take(600, 200)); expect(usualPart(f)).toEqual({ from: 0, to: 260 }); expect(usualPart(f, [], null, 400)).toEqual({ from: 0, to: 460 }); expect(usualPart(f, [150])).toEqual({ from: 0, to: 150 });
  // Ghost Luigi stands somewhere on the way: his run begins as he is passed, or at the first of two marks.
  const at = [400, 0, 0]; expect(nearestFrame(f, at)).toBe(50); expect(usualPart(f, [], at)).toEqual({ from: 50, to: 260 }); expect(usualPart(f, [30, 180], at)).toEqual({ from: 30, to: 180 }); expect(usualPart(f, [40], at)).toEqual({ from: 40, to: 260 }); expect(usualPart(f, [240], at)).toEqual({ from: 50, to: 240 });
  expect(usualPart(framesOf(take(3, 0)))).toEqual({ from: 0, to: 2 });
});
test("the animation of a frame is found by its name, its number, or the most of a mix", () => {
  const jump = String.fromCharCode(0x83, 0x57, 0x83, 0x83, 0x83, 0x93, 0x83, 0x76); expect(animOf(frame(0, { name: jump }) as any)).toBe("Jump"); expect(animOf(frame(0, { name: "", hash: nameHash(jump) }) as any)).toBe("Jump"); expect(animOf(frame(0, { name: "Nothing like it" }) as any)).toBe("");
  const walk = parseInt("1yz09qh", 36); expect([[1, 0, 0, 0], [0, 0.2, 0.8, 0], [0, 0, 0, 1]].map((tracks) => animOf(frame(0, { name: "", hash: walk, tracks }) as any))).toEqual(["WalkSoft", "Run", "Wait"]);
});

/** A galaxy with a zone, in which the objects are; its layer A is only there in stars 1 and 3. */
function stage(objects: [string, object][]) {
  const items = objects.map(([name, args], id) => ({ id, layer: "layera", row: { name, Obj_arg0: -1, Obj_arg7: -1, ...args } })), zone = { name: "HillZone", items: (k: string) => (k === "object" ? items : [{ row: { MarioNo: 0 } }, { row: { MarioNo: 2 } }]), instances: [{ layers: [["HillGalaxy", "common"]] }] };
  return { name: "HillGalaxy", zoneList: { rows: [{ ZoneName: "HillGalaxy" }, { ZoneName: "SkyZone" }, { ZoneName: "HillZone" }] }, scenarios: { rows: [1, 2, 3].map((ScenarioNo) => ({ ScenarioNo })) }, zones: new Map([["HillGalaxy", { name: "HillGalaxy", items: () => [], instances: [{ layers: [] }] }], ["HillZone", zone]]), layerOn: (_: string, layer: string, n: number) => layer !== "layera" || n !== 2 } as any;
}
test("everything in a galaxy that shows a recording is found", () => {
  const all = ghostsOf(stage([["Coin", {}], ["Dreamer", { Obj_arg0: 2 }], ["GhostAttackGhost", {}], ["SuperDreamer", { Obj_arg0: 5 }]])) as any[]; expect(all.map((t) => [t.title, t.kind, t.number, t.star, t.start, t.zone, t.begins])).toEqual([["Ghost Luigi", "luigi", 1, 1, 0, 2, true], ["Ghost Luigi", "luigi", 3, 3, 0, 2, true], ["Cosmic Spirit", "tips", 5, 1, 5, 2, false], ["Tip Network", "tips", 2, 1, 2, 2, true]]);
  expect((ghostsOf(stage([["GhostAttackGhost", { Obj_arg7: 9 }]]), true) as any[]).map((t) => [t.number, t.stars])).toEqual([[9, [1, 3]]]);
});
test("a try that would not play the same way says why", () => {
  const target = { kind: "tips", title: "Tip Network", start: 2, zone: 1, stars: [1, 3] } as any, ok = { start: 2, zone: 1, scenario: 3, pad: new Uint8Array(1) }; expect(unfit(ok, target)).toBe(""); expect(unfit({}, { kind: "luigi" })).toBe("");
  for (const [more, why] of [[{ luigi: true }, "as Luigi"], [{ start: 0 }, "start point 0."], [{ zone: 0 }, "of another zone"], [{ scenario: 2 }, "star 2"], [{ arrival: true }, "flying into"], [{ pad: null }, "progress"]] as const) expect(unfit({ ...ok, ...more }, target)).toContain(why);
});
test("the way to the place is a script the editor can build", () => {
  for (const show of ["", "Dreamer", "SuperDreamer"]) { const text = bootScript({ galaxy: "HillGalaxy", star: 3, start: 2, zone: 1, show }); expect(compile("Way", text).errors).toEqual([]); expect(text).toContain(show ? `game.showTips("HillGalaxy", 3, 2, 1, ${show === "SuperDreamer"})` : 'game.goTo("HillGalaxy", 3, 2, 1, true)'); }
  expect(() => bootScript({ galaxy: 'A") os.exit("' })).toThrow("not the name");
});
test("a recording goes into the archive of its galaxy, takes the place of the old one, and comes out with undo", async () => {
  const game = new Game({ id: "smg2", region: "E", root: "C:/g", disk: { read: async () => null, list: async () => [] } } as any) as any;
  const run = writeGst([frame(0), frame(8)]), other = writeGst([frame(0), frame(8), frame(16)]), doc = await putGhost(game, "HillGalaxy", "luigi", 3, run); await putGhost(game, "HillGalaxy", "tips", 0, pad(10)); expect(doc).toBe(await openGhosts(game, "HillGalaxy"));
  const list = () => recordings(doc).map((r: any) => [r.kind, r.number, lengthOf(r.kind, doc.files.find((f: any) => f.path === r.path).data)]); expect(list()).toEqual([["luigi", 3, 2], ["tips", 0, 10]]); await putGhost(game, "HillGalaxy", "luigi", 3, other); expect(list()).toEqual([["luigi", 3, 3], ["tips", 0, 10]]);
  game.history.undo(); expect(list()).toEqual([["luigi", 3, 2], ["tips", 0, 10]]); await dropGhost(game, "HillGalaxy", ghostPath("tips", 0)); expect(list()).toEqual([["luigi", 3, 2]]); await expect(putGhost(game, "HillGalaxy", "tips", 1, run)).rejects.toThrow("not a recording"); expect(ghostArchive("HillGalaxy")).toBe("StageData/HillGalaxy/HillGalaxyGhost.arc");
});

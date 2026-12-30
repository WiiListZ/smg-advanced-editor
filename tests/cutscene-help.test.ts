// Letting everybody act in a cutscene, the helper nobody sees, and how the camera goes from one shot to the next.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { GLIDE, glideIn, glideOut, glideStep, newShot, setGlideIn, setGlideOut } from "../web/js/core/cutscene-shots.js";
import { SHAPES, hasSceneLines, sceneChange, sceneLines, scenePlaces, withoutSceneLines, writeLines } from "../web/js/core/scene-program.js";
import { DirectOverlay, PROGRAM } from "../web/js/core/overlay.js";
import { actionNumber } from "../web/js/data/cutscene-words.js";
import { HELPER, sceneRole } from "../web/js/data/scene-members.js";
import { linkedTo, mutes, sceneProblems, takesPart } from "../web/js/core/scene-repairs.js";
import { createTable } from "../web/js/formats/bcsv.js";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), BLR = 0x4e800020;
/** A program with only what the change looks for, each function at its own place. */
function program(more: number[] = []) {
  const at = new Map<string, number>(), code: number[] = [], base = 0x80004000, later: [number, string][] = [];
  const put = (name: string, words: number[]) => { at.set(name, base + code.length * 4); code.push(...words, 0); }, shape = (name: string, words: number[], calls: Record<number, string>) => { const here = code.length; put(name, words.map((w) => (w === -1 ? 0x48000001 : w))); for (const [i, to] of Object.entries(calls)) later.push([here + +i, to]); };
  for (const n of ["read1", "read2", "finds", "other"]) put(n, [BLR]); put("keeps", [0x80a30000 | 0x140, 0, (0x90830000 | 0x100) >>> 0, (0x90a30000 | 0x104) >>> 0, 0, 0, 0, BLR].map((w) => w >>> 0));
  shape("join", SHAPES.JOIN, {}); shape("takes", SHAPES.PASS, { 7: "other", 10: "join" }); shape("keep", SHAPES.PASS, { 7: "finds", 10: "keeps" }); shape("talk1", SHAPES.TALK, { 23: "read1" }); shape("talk2", SHAPES.TALK, { 23: "read2" }); shape("room", [...SHAPES.ROOM, ...Array(150).fill(0x60000000)], {}); code.push(...more);
  for (const [i, to] of later) code[i] = (0x48000001 | ((at.get(to)! - (base + i * 4)) & 0x3fffffc)) >>> 0;
  const out = new Uint8Array(0x100 + code.length * 4), v = new DataView(out.buffer); v.setUint32(0, 0x100); v.setUint32(0x48, base); v.setUint32(0x90, code.length * 4); code.forEach((w, i) => v.setUint32(0x100 + i * 4, w >>> 0)); return { dol: out, at };
}
test("the change goes into the program, is recognised there, and comes out again", () => {
  const { dol, at } = program(), lines = sceneLines(dol); expect(sceneChange(dol)!.on).toBe(false); expect(scenePlaces(lines).map((p) => p.at)).toEqual([at.get("room")!, at.get("talk1")! + 23 * 4, at.get("talk2")! + 23 * 4, at.get("takes")! + 40]);
  const made = writeLines(dol, lines)!; expect(sceneChange(made)!.on).toBe(true); expect(sceneLines(made)).toBe(""); expect(writeLines(made, lines)).toBeNull(); expect(writeLines(made, lines, true)).toEqual(dol);
});
test("a program that is not as expected is left alone", () => { const { dol, at } = program([BLR]); expect(sceneChange(dol)!.on).toBe(false); expect(sceneChange(program([(0x48000001 | ((at.get("room")! - (0x80004000 + (dol.length - 0x100) - 4)) & 0x3fffffc)) >>> 0]).dol)).toBeNull(); expect(sceneChange(new Uint8Array(0x200))).toBeNull(); });
test("among the patches of a mod only its own lines are touched", () => {
  const lines = sceneLines(program().dol), mine = '<memory offset="0x80700000" value="60000000" />', both = `${mine}\n${lines}`; expect([hasSceneLines(both, lines), hasSceneLines(mine, lines), hasSceneLines(lines.split("\n").slice(1).join("\n"), lines)]).toEqual([true, false, false]); expect(withoutSceneLines(both, lines)).toBe(mine);
});
test("the program of the game is kept beside the other originals and put back, and never goes into a mod as a file", async () => {
  const files = new Map([["C:/g/sys/main.dol", "program"], ["C:/g/files/ObjectData/Coin.arc", "coin"]]), bytes = (s: string) => new TextEncoder().encode(s), text = (d: any) => new TextDecoder().decode(d), name = (p: string) => [...files.keys()].find((k) => k.toLowerCase() === p.toLowerCase()) || p;
  const d: any = { read: async (p: string) => (files.has(name(p)) ? bytes(files.get(name(p))!) : null), write: async (p: string, x: Uint8Array) => { files.set(name(p), text(x)); }, remove: async (p: string) => { files.delete(name(p)); }, copy: async (a: string, b: string) => { files.set(name(b), files.get(name(a))!); }, same: async (l: [string, string][]) => l.map(([a, b]) => files.get(name(a)) === files.get(name(b))),
    list: async (dir: string) => [...files.keys()].filter((k) => k.toLowerCase().startsWith(`${dir.toLowerCase()}/`)).map((k) => ({ path: k.slice(dir.length + 1), dir: false, size: 1, time: 1 })) };
  const o: any = new DirectOverlay(d, "C:/own", "C:/g"); await o.refresh(); await o.keep(PROGRAM); await d.write(o.target(PROGRAM), bytes("changed")); await o.refresh(); expect(files.get("C:/g/sys/main.dol")).toBe("changed"); expect(files.get(o.original(PROGRAM))).toBe("program");
  await o.moveOut(); expect(files.get("C:/g/sys/main.dol")).toBe("program"); expect([...files.keys()].filter((k) => /main\.dol/i.test(k))).toEqual(["C:/g/sys/main.dol"]);
});
test("who may act and talk in a scene, as the games are and with the change", () => {
  expect(sceneRole("smg1", "HoneyBee")).toEqual({ known: true, acts: false, talks: false, helped: true }); expect(sceneRole("smg1", "HoneyBee", true)).toMatchObject({ acts: true, talks: true }); expect(sceneRole("smg2", "Penguin")).toMatchObject({ acts: true, talks: true });
  for (const g of ["smg1", "smg2"]) { expect(sceneRole(g, HELPER).acts).toBe(true); expect(sceneRole(g, "MyOwnPlanet").known).toBe(false); expect(sceneRole(g, "Coin", true).talks).toBe(false); }
});
test("a scene knows who is in it, and who cannot speak", () => {
  const item = (name: string, DemoGroupId = 3, kind = "object") => ({ kind, row: { name, DemoGroupId } }), demo: any = { row: { l_id: 3 }, zone: { items: () => [item("Kinopio"), item("Coin", 4), item("Area", 3, "area")] } }, game: any = { id: "smg2" };
  expect(linkedTo(demo).map((i: any) => i.row.name)).toEqual(["Kinopio"]); expect([takesPart(game, linkedTo(demo)), takesPart(game, [item("MyOwnThing")]), takesPart(game, []), takesPart(game, [item("SignBoard")]), takesPart(game, [item("SignBoard")], true)]).toEqual(["yes", "maybe", "no", "no", "yes"]);
  const cut: any = { rows: () => [{ CastName: "a", ActionType: actionNumber("smg2", "talk") }, { CastName: "b", ActionType: actionNumber("smg2", "talk") }] }, of = (changed: boolean) => mutes(game, cut, { changed, nameOf: (n: string) => (n === "a" ? "SignBoard" : "Penguin") }); expect([of(false), of(true)]).toEqual([["SignBoard"], []]);
});
test("a galaxy without scenes has nothing to repair", async () => { expect(await sceneProblems({ id: "smg2", peek: async () => null } as any, { zones: new Map([["A", { name: "A", items: () => [] }]]) } as any, {})).toEqual([]); });
test("a shot comes in and leaves as it is told", () => {
  const cam = newShot(createTable([["camint", 0], ["camendint", 0], ["fovy", 2]] as any)); expect([glideIn({}, cam), glideOut({}, cam)]).toEqual([0, 60]); expect(glideIn({}, {})).toBe(GLIDE); expect(glideOut({}, { "eflag.enableErpFrame": 1, camint: 30 })).toBe(30);
  // Changing how it comes in leaves alone how it goes out.
  const old = { "eflag.enableErpFrame": 1, camint: 30 }, next = { ...old, ...(setGlideIn({}, 90, old) as any).cam }; expect([glideIn({}, next), glideOut({}, next)]).toEqual([90, 30]); expect(glideOut({}, { ...next, ...(setGlideOut({}, 0) as any).cam })).toBe(0);
  const flight = { AnimCameraName: "A", AnimCameraStartFrame: -1, AnimCameraEndFrame: 0 }; expect([glideIn(flight, null), glideOut(flight, null)]).toEqual([GLIDE, 0]); expect(setGlideIn(flight, 20, null)).toEqual({ row: { AnimCameraStartFrame: 20 } });
});
test("a glide begins where the picture is and ends exactly at the next shot", () => {
  const view = (eye: any, target: any, fov: number) => ({ eye, target, up: V(0, 1, 0), fov }), a = view(V(0, 0, 1000), V(), 45), b = view(V(2000, 0, 0), V(0, 100, 0), 30); let now: any = a, last = 0; expect(glideStep(a, b, 0, 60)).toBe(a); expect(glideStep(a, b, 60, 60)).toBe(b); expect(glideStep(a, b, 0, 0)).toBe(b);
  for (let n = 0; n <= 60; n++) { now = glideStep(now, b, n, 60); const gone = 45 - now.fov; expect(gone).toBeGreaterThanOrEqual(last); last = gone; expect(now.eye.length()).toBeGreaterThan(900); } expect(now).toBe(b);
});

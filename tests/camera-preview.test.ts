// The camera of a script in "Try it": shakes as strong as in the game, and movements that take their time.
import { expect, test } from "bun:test";
import { compile } from "../web/js/lua/compile.js";
import { Trial } from "../web/js/lua/run.js";

const trial = (text: string) => { const r = compile("Test", text) as any; expect(r.errors).toEqual([]); return new Trial(r) as any; };
const highest = (t: any, frames: number) => { let most = 0; for (let i = 0; i < frames; i++) { t.step(); most = Math.max(most, Math.abs(t.shakeNow)); } return most; };

test("a shake moves the picture and ends", () => {
  const of = (how: string) => highest(trial(`object {}\nfunction onStart() camera.shake("${how}") end`), 30), weak = of("weak"), normal = of("normal"), strong = of("strong");
  expect(weak).toBeGreaterThan(0.005); expect(normal / weak).toBeCloseTo(5); expect(strong / normal).toBeCloseTo(6);
  const t = trial('object {}\nfunction onStart() camera.shake("strong") end'); highest(t, 40); expect(t.shakeNow).toBe(0);
});
test("the functions of the game shake too", () => {
  expect(highest(trial("object {}\nfunction onStart() MR.shakeCameraVeryStrong() end"), 30)).toBeGreaterThan(0.3);
});
test("look takes its time, back gives the picture back", () => {
  const t = trial("object {}\nfunction onStart() camera.look(vec(0, 100, 500), vec(0, 0, 0), 1) wait(2) camera.back(0.5) end");
  t.step(); expect(t.camera.on).toBe(true); for (let i = 0; i < 29; i++) t.step(); expect(t.cameraWay).toBeCloseTo(0.5, 1); for (let i = 0; i < 40; i++) t.step(); expect(t.cameraWay).toBe(1);
  for (let i = 0; i < 60; i++) t.step(); expect(t.camera.on).toBe(false); expect(t.cameraWay).toBeLessThan(1); for (let i = 0; i < 40; i++) t.step(); expect(t.cameraWay).toBe(1);
});
test("camera.position is where the picture is", () => {
  const t = trial("object {}\nfunction onStart() wait(0.1) print(camera.position.x) end"); t.lookFrom({ x: 7, y: 8, z: 9 }, { x: 0, y: 0, z: 0 }); for (let i = 0; i < 10; i++) t.step(); expect(t.log.at(-1).text).toContain("7");
});

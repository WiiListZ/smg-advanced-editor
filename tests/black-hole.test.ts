// Black holes: how large they look, where they swallow, and Mario's way into one. The numbers of the
// places were measured in the game: Mario is caught when the middle of his body comes in.
import { expect, test } from "bun:test";
import { GONE, HIDDEN, MOST, Suction, Swallowed, holeAs, holeEdge, holeLook, holeReach, isBlackHole } from "../web/js/core/black-hole.js";
import { holeLines } from "../web/js/editor/shapes.js";

const row = (name: string, x: number, y: number, z: number, look = -1) => ({ name, scale_x: x, scale_y: y, scale_z: z, Obj_arg0: look }), ball = row("BlackHole", 2, 9, 9), box = row("BlackHoleCube", 1, 2, 3, 1500);
const seeded = (n = 1) => () => (n = (n * 16807) % 2147483647) / 2147483647;

test("how large one looks and where it swallows are two things", () => {
  expect([ball, box, { name: "Coin" }].map((r) => isBlackHole(r.name))).toEqual([true, true, false]);
  expect([ball, box, row("BlackHole", 2, 2, 2, 500), row("BlackHoleCube", 8, 8, 8), row("BlackHole", 1, 1, 1, -5000)].map(holeLook)).toEqual([2, 1.5, 0.5, 1, 5]);
  expect(holeReach(ball)).toEqual({ radius: 1000 } as any); expect(holeReach(box)).toEqual({ half: [500, 1000, 1500] } as any);
  expect([holeEdge(ball, [0, 1, 0]), holeEdge(box, [0, 0, -1])]).toEqual([1000, 1500]); expect(holeEdge(box, [Math.SQRT1_2, Math.SQRT1_2, 0])).toBeCloseTo(500 * Math.SQRT2, 3);
});
test("the other shape keeps the look, and all of the box is still inside", () => {
  const cube = { ...ball, ...holeAs(ball, true) }, round = { ...box, ...holeAs(box, false) };
  expect([cube.name, holeLook(cube)]).toEqual(["BlackHoleCube", 2]); expect(holeReach(cube)).toEqual({ half: [1000, 1000, 1000] } as any);
  expect([round.name, holeLook(round)]).toEqual(["BlackHole", 1.5]); expect(holeReach(round)).toEqual({ radius: 1500 } as any);
  expect(holeAs(row("BlackHoleCube", 3, 3, 3, 3000), false).Obj_arg0).toBe(-1); // no look of its own when it is the one it would have
});
test("the outline is where it swallows, with arrows that point to the middle", () => {
  const span = (r: any) => { const p = holeLines(r), m = [0, 0, 0]; for (let i = 0; i < p.length; i++) m[i % 3] = Math.max(m[i % 3], Math.abs(p[i])); return m; };
  span(ball).forEach((v) => expect(v).toBeCloseTo(1000, 0)); span(box).forEach((v, i) => expect(v).toBeCloseTo([500, 1000, 1500][i], 3));
});
test("specks are drawn in and never run out", () => {
  const s = new Suction(seeded()); let most = 0, least = 1e9; for (let i = 0; i < 400; i++) { s.step(); most = Math.max(most, s.count); least = Math.min(least, s.count); for (let k = 0; k < s.count; k++) { const [x, y, z, size] = s.at.subarray(k * 4, k * 4 + 4); expect(Math.hypot(x, y, z)).toBeLessThan(620); expect(size).toBeGreaterThan(0); expect(size).toBeLessThanOrEqual(1); } }
  expect(least).toBeGreaterThan(0); expect(most).toBeLessThanOrEqual(MOST);
});
test("Mario goes round the black hole, always smaller, and ends in its middle", () => {
  const hole = [100, 200, 300], m = new Swallowed({ hole, from: [1100, 200, 300], eye: [100, 600, 3300], back: [0, 0, 1] }), far = () => Math.hypot(...m.at.map((v: number, i: number) => v - hole[i])); let before = far(), size = m.scale, around = 0, last = 0;
  expect(before).toBeCloseTo(1000, 6);
  for (let i = 0; i < GONE; i++) { m.step(); expect(far()).toBeLessThanOrEqual(before + 1e-6); expect(m.scale).toBeLessThanOrEqual(size); before = far(); size = m.scale; const a = Math.atan2(m.at[1] - hole[1], m.at[0] - hole[0]); around += Math.abs(Math.atan2(Math.sin(a - last), Math.cos(a - last))); last = a; expect(m.hidden).toBe(m.frame >= HIDDEN); }
  expect(before).toBeLessThan(10); expect(size).toBeCloseTo(0.7, 6); expect(around).toBeGreaterThan(Math.PI * 4);
});

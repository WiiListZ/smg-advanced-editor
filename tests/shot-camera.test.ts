// The ready ways of a moving camera, and the object that keeps them in the files of the game.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { MOVES } from "../web/js/core/cutscene-shots.js";
import { helperValues, keeperValues, takesPart } from "../web/js/core/scene-repairs.js";
import { HELPER, KEEPER, sceneRole, unseen } from "../web/js/data/scene-members.js";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), view = { eye: V(0, 200, 1000), target: V(0, 100, 0), up: V(0, 1, 0), fov: 45 }, last = (id: string) => (MOVES as any)[id][1](view).at(-1), far = (v: any) => v.eye.distanceTo(v.target);

test("each ready way does what its name says", () => {
  // The camera looks along -Z: its right is +X.
  expect(last("left").eye.x).toBeLessThan(-200); expect(last("right").eye.x).toBeGreaterThan(200); expect(last("rise").eye.y).toBeGreaterThan(350); expect(far(last("closer"))).toBeLessThan(far(view) * 0.6); expect(far(last("away"))).toBeGreaterThan(far(view) * 1.7);
  for (const id of ["left", "right", "rise"]) expect(far(last(id))).toBeCloseTo(far(view), 3);
  const [a, b] = (MOVES as any).across[1](view); expect(a.eye.x).toBeLessThan(0); expect(b.eye.x).toBeGreaterThan(0); expect(b.eye.x - b.target.x).toBeCloseTo(0, 3);
  for (const id of Object.keys(MOVES)) if (id !== "across") expect((MOVES as any)[id][1](view)[0].eye.distanceTo(view.eye)).toBeCloseTo(0, 3);
});
test("the object that keeps the way takes part in both games and is not shown as somebody", () => {
  const demo = { row: { pos_x: 1, pos_y: 2, pos_z: 3, l_id: 7 } }, row = keeperValues(demo) as any; expect(row.name).toBe(KEEPER); expect(row.DemoGroupId).toBe(7); expect(unseen(row)).toBe(true); expect(unseen(helperValues(demo))).toBe(true); expect(unseen({ name: KEEPER, scale_x: 1 })).toBe(false); expect(unseen({ name: "Kinopio", scale_x: 0.01 })).toBe(false);
  for (const id of ["smg1", "smg2"]) { expect(sceneRole(id, KEEPER).acts).toBe(true); expect(takesPart({ id }, [{ row }])).toBe("yes"); } expect(HELPER).not.toBe(KEEPER);
});

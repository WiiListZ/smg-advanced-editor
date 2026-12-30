// Cameras of a cutscene set by saying whom they show, or by dragging the picture.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { cameraPose } from "../web/js/core/cameras.js";
import { clearest, SIDES, SIZES, closer, frameBoth, frameOf, inPicture, orbit, rayOf, slide, stillCamera } from "../web/js/core/cutscene-shots.js";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), toad = { feet: V(100, 50, -300), height: 140, width: 90, depth: 60, up: V(0, 1, 0), front: V(0, 0, 1) };
const blank = { camtype: "CAM_TYPE_XZ_PARA", id: "e:x[Part1]", angleA: 0, angleB: 0, dist: 0, "wpoint.X": 0, "wpoint.Y": 0, "wpoint.Z": 0, "axis.X": 0, "axis.Y": 0, "axis.Z": 0, "up.X": 0, "up.Y": 0, "up.Z": 0, "woffset.X": 0, "woffset.Y": 0, "woffset.Z": 0, loffset: 0, loffsetv: 0, roll: 0, fovy: 45, num1: 0, num2: 0, "flag.nofovy": 0 };

test("every framing shows the one it was asked for, and closer ones show less", () => {
  const head = toad.feet.clone().add(V(0, 115, 0)); let last = 0;
  for (const size of Object.keys(SIZES)) { const v = frameOf(toad, size), d = v.eye.distanceTo(v.target); expect(d).toBeGreaterThan(last); last = d; }
  for (const size of Object.keys(SIZES)) for (const side of Object.keys(SIDES)) { const p = inPicture(frameOf(toad, size, side), head)!; expect(p.x > 0.2 && p.x < 0.8 && p.y > 0 && p.y < 1).toBe(true); }
  expect(frameOf(toad, "half", "front").eye.z).toBeGreaterThan(toad.feet.z); expect(frameOf(toad, "half", "behind").eye.z).toBeLessThan(toad.feet.z);
  expect(frameOf(toad, "far", "front", { reach: () => 260 }).eye.distanceTo(frameOf(toad, "far").target)).toBeCloseTo(260, 3);
});
test("two at once are both in the picture, the first one on the left", () => {
  const mario = { ...toad, feet: V(500, 50, -300), height: 160 }, v = frameBoth(toad, mario), a = inPicture(v, toad.feet)!, b = inPicture(v, mario.feet)!; expect(a.x).toBeLessThan(0.5); expect(b.x).toBeGreaterThan(0.5); for (const p of [a, b]) expect(p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1).toBe(true);
});
test("the ray under a point goes where that point is drawn", () => {
  const v = frameOf(toad, "whole", "left"), r = rayOf(v, 0.3, 0.7), p = r.origin.clone().addScaledVector(r.direction, 700), at = inPicture(v, p)!; expect(at.x).toBeCloseTo(0.3, 6); expect(at.y).toBeCloseTo(0.7, 6); expect(inPicture(v, v.eye.clone().addScaledVector(r.direction, -50))).toBeNull();
});
test("dragging goes round, slides and comes closer without losing what it looks at", () => {
  const v = frameOf(toad, "whole"), d = v.eye.distanceTo(v.target), round = orbit(v, 0.2, 0.05); expect(round.target.equals(v.target)).toBe(true); expect(round.eye.distanceTo(round.target)).toBeCloseTo(d, 4); expect(round.eye.distanceTo(v.eye)).toBeGreaterThan(10);
  expect(orbit(v, 0, 5).eye.y).toBeLessThan(v.target.y + d); expect(closer(v, 0.5).eye.distanceTo(v.target)).toBeCloseTo(Math.max(110, d / 2), 4);
  // What was under the pointer stays under it while the picture slides.
  const moved = slide(v, 0.1, 0), p = inPicture(moved, v.target)!; expect(p.x).toBeCloseTo(0.6, 4); expect(p.y).toBeCloseTo(0.5, 4);
});
test("the camera of the zone shows what the picture showed, also in a turned zone and upside down", () => {
  const turned = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.4, 1.1, -0.3)).setPosition(2000, -500, 800), over = { ...toad, up: V(0, -1, 0) };
  for (const zone of [new THREE.Matrix4(), turned]) for (const who of [toad, over]) for (const side of ["front", "behind", "above", "side"]) {
    const view = frameOf(who, "whole", side), row = stillCamera({ ...blank }, view, zone), stand = { mario: V(9000, 9000, 9000), up: V(0, 1, 0), front: V(0, 0, 1), zone }, seen = cameraPose(row, stand)!;
    expect(row.camtype).toBe("CAM_TYPE_POINT_FIX"); expect(seen.eye.distanceTo(view.eye)).toBeLessThan(4); expect(seen.target.distanceTo(view.target)).toBeLessThan(2); expect(seen.up.clone().normalize().dot(view.up)).toBeGreaterThan(0.99); expect(seen.fov).toBe(45);
  }
  expect(cameraPose(stillCamera({ ...blank }, { ...frameOf(toad), fov: 30 }, new THREE.Matrix4()), { mario: V(), up: V(0, 1, 0), front: V(0, 0, 1), zone: new THREE.Matrix4() })!.fov).toBe(30);
});
test("the camera goes round what stands in the way, and stays when nothing is clearer", () => {
  const make = (turn: number) => ({ turn, room: turn === 25 ? 0.4 : 1 }) as any;
  expect(clearest(make, () => 0, [0, 25, -25]).turn).toBe(0);
  expect(clearest(make, (v: any) => (v.turn === 0 ? 2 : 0), [0, 25, -25, 45]).turn).toBe(-25); // 25 has a wall close behind.
  expect(clearest(make, () => 3, [0, 25, -25]).turn).toBe(0);
});

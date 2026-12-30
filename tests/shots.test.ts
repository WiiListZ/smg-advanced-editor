// The end of an intro: the game covers it, so the camera waits there.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { addView, keepWaiting, lastView, movesAtEnd, newFlight, poseAt, setKey, wait, waiting } from "../web/js/core/shots.js";
import { localToWorldView, worldToLocalPose } from "../web/js/core/cameras.js";

const view = (x: number) => [x, 500, 0, x, 0, 3000, 0, 45], x = (f: any, t: number) => Math.round(poseAt(f, t)[0]);
const flight = () => newFlight([view(0), view(1000), view(4000)], 300) as any;

test("the camera waits at its last view", () => {
  const f = flight(); expect(waiting(f)).toBeNull(); expect(movesAtEnd(f, 60)).toBe(true); wait(f, 62);
  expect(f.frames).toBe(299 + 1 + 62); expect(waiting(f)).toBeTruthy(); expect(lastView(f).t).toBe(299); expect(movesAtEnd(f, 60)).toBe(false);
  for (let t = 299; t < f.frames; t++) expect(x(f, t)).toBe(4000); const n = f.frames; wait(f, 62); expect(f.frames).toBe(n);
});
test("a view added after the end gets the wait too, one in the middle does not", () => {
  const f = flight(); addView(f, 400, view(9000), 62); expect(f.frames).toBe(463); expect(x(f, 400)).toBe(9000); expect(x(f, 462)).toBe(9000);
  addView(f, 430, view(12000), 62); expect(f.frames).toBe(493); expect([x(f, 400), x(f, 430), x(f, 492)]).toEqual([9000, 12000, 12000]); expect(f.shots[0].keys.length).toBe(6);
  addView(f, 80, view(500), 62); expect(f.frames).toBe(493); expect(x(f, 80)).toBe(500);
});
test("it goes on waiting when its last view changes", () => {
  const f = flight(); wait(f, 62); const q = waiting(f)!, pose = [...q.pose]; setKey(f, 299, view(7000), 0); keepWaiting(f, q, pose); expect(x(f, 361)).toBe(7000);
  const r = waiting(f)!, was = [...r.pose]; setKey(f, 361, view(100), 0); keepWaiting(f, r, was); expect(x(f, 361)).toBe(100); expect(x(f, 299)).toBe(7000);
});
test("cutscene .canm local <-> world pose conversion round-trips accurately under rotated and upside-down anchors", () => {
  const poses = [
    [250, 400, 1200, 0, 100, 0, 0, 45],
    [-800, 350, 900, 120, 80, -200, 18.5, 32],
    [100, -200, 600, 0, 50, 0, -27.25, 60],
  ];
  const anchors = [
    null,
    new THREE.Matrix4().makeRotationY(Math.PI / 3).setPosition(1500, -400, 2800),
    new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.PI, 0.7, -0.45, "ZYX")).setPosition(-3000, 1200, 500),
  ];
  for (const m of anchors) {
    const inv = m ? m.clone().invert() : null;
    for (const p of poses) {
      const world = localToWorldView(p, m);
      const back = worldToLocalPose(world, inv);
      for (let i = 0; i < 8; i++) expect(Math.abs(back[i] - p[i])).toBeLessThan(0.05);
    }
  }
});

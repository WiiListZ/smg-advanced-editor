import { expect, test } from "bun:test";
import { flightFrames, flightOf, isLauncher, launcherPose, pathFromFlight, resample, usualFrames } from "../web/js/core/flight.js";
import { pathCurve } from "../web/js/editor/shapes.js";

const P = (p: number[], a = p, b = p) => ({ pnt0_x: p[0], pnt0_y: p[1], pnt0_z: p[2], pnt1_x: a[0], pnt1_y: a[1], pnt1_z: a[2], pnt2_x: b[0], pnt2_y: b[1], pnt2_z: b[2] });
const far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const toSegment = (p: number[], a: number[], b: number[]) => { const d = b.map((v, i) => v - a[i]), l = d.reduce((n, v) => n + v * v, 0), t = l ? Math.min(1, Math.max(0, d.reduce((n, v, i) => n + v * (p[i] - a[i]), 0) / l)) : 0; return far(p, a.map((v, i) => v + d[i] * t)); };
/** How far the path strays from what was flown. */
const stray = (flown: number[][], points: any[]) => { const c = pathCurve({ type: "Bezier" }, points, 60) as number[][]; return Math.max(...flown.map((p) => Math.min(...c.slice(1).map((q, i) => toSegment(p, c[i], q))))); };
const way = (n: number, f: (t: number) => number[]) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

test("which objects throw Mario", () => {
  for (const n of ["SuperSpinDriver", "SuperSpinDriverPink", "SuperSpinDriverGreen", "SpinDriver"]) expect(isLauncher(n)).toBe(true);
  for (const n of ["SpinDriverEarthenPipePlanet", "SpinDriverPath", "Coin", undefined]) expect(isLauncher(n as any)).toBe(false);
});

test("two points are an arc: over the height of the first, down to the second", () => {
  const f = flightOf([0, 0, 0], { type: "Bezier" }, [P([5000, 3000, 0]), P([5000, 0, 0])])!;
  expect(f.arc).toBe(true); expect(far(f.at(0), [0, 0, 0])).toBeLessThan(1e-6); expect(far(f.at(1), [5000, 0, 0])).toBeLessThan(1e-6);
  expect(Math.max(...way(200, (t) => f.at(t)).map((p) => p[1]))).toBeCloseTo(3000, 0); expect(far(f.at(0.5), [2500, 3000, 0])).toBeLessThan(1);
  // The end is lower than the star, seen from the first point.
  const g = flightOf([0, 0, 0], {}, [P([4000, 1000, 0]), P([4000, -3000, 0])])!; expect(Math.max(...way(400, (t) => g.at(t)).map((p) => p[1]))).toBeCloseTo(1000, 0); expect(far(g.at(1), [4000, -3000, 0])).toBeLessThan(1e-6);
});

test("three points are a curve that begins at the star, at one speed", () => {
  const f = flightOf([0, 200, 0], { type: "Bezier" }, [P([0, 0, 0]), P([1000, 0, 0]), P([9000, 0, 0])])!;
  expect(f.arc).toBe(false); expect(f.at(0)).toEqual([0, 200, 0]); expect(far(f.at(0.5), [4500, 0, 0])).toBeLessThan(1); expect(far(f.at(1), [9000, 0, 0])).toBeLessThan(1);
  expect(flightOf([0, 0, 0], {}, [])).toBe(null); expect(flightFrames({ Obj_arg0: -1 })).toBe(300); expect(flightFrames({ Obj_arg0: 90 })).toBe(90);
});

test("a straight flight becomes three points on a line", () => {
  const flown = way(300, (t) => [t * 20000, t * 5000, 0]), p = pathFromFlight(flown)!;
  expect(p.length).toBe(3); expect([p[0].pnt0_x, p[0].pnt0_y]).toEqual([0, 0]); expect([p[2].pnt0_x, p[2].pnt0_y]).toEqual([20000, 5000]); expect(stray(flown, p)).toBeLessThan(40);
});

test("a flight round a planet and an S keep their shape with few points", () => {
  const round = way(500, (t) => [Math.cos(t * 4) * 6000, t * 3000, Math.sin(t * 4) * 6000]), s = way(400, (t) => [t * 30000, Math.sin(t * Math.PI * 2) * 5000, Math.cos(t * 3) * 2000]);
  for (const flown of [round, s]) { const p = pathFromFlight(flown)!; expect(p.length).toBeGreaterThanOrEqual(3); expect(p.length).toBeLessThanOrEqual(7); expect(stray(flown, p)).toBeLessThan(420); expect(p.every((x) => Object.values(x).every(Number.isFinite))).toBe(true); }
});

test("a trembling hand, a stop and a sharp turn do no harm", () => {
  let seed = 7; const shake = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 120;
  const flown = way(600, (t) => [t * 24000 + shake(), Math.sin(t * 3) * 4000 + shake(), shake()]), p = pathFromFlight(flown)!; expect(p.length).toBeLessThanOrEqual(6); expect(stray(flown, p)).toBeLessThan(450);
  const turn = [...way(80, (t) => [t * 8000, 0, 0]), ...Array.from({ length: 50 }, () => [8000, 0, 0]), ...way(80, (t) => [8000, t * 8000, 0])], q = pathFromFlight(turn)!; expect(stray(turn, q)).toBeLessThan(500); expect(q.length).toBeLessThanOrEqual(9);
  expect(pathFromFlight([[1, 1, 1], [1, 1, 1]])).toBe(null); expect(pathFromFlight([[0, 0, 0], [300, 0, 0]])!.length).toBe(3);
});

test("points at equal distances, and a usual time", () => {
  const r = resample([[0, 0, 0], [70, 0, 0], [1000, 0, 0]], 100); expect(r.length).toBe(11); expect(r[3][0]).toBeCloseTo(300, 6); expect(r.at(-1)).toEqual([1000, 0, 0]);
  expect(usualFrames("SuperSpinDriver", 36000)).toBe(300); expect(usualFrames("SuperSpinDriver", 500)).toBe(120); expect(usualFrames("SpinDriver", 4500)).toBe(100); expect(usualFrames("SuperSpinDriver", 9e6)).toBe(600);
});

const dot3 = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const det3 = (x: number[], y: number[], z: number[]) => x[0] * (y[1] * z[2] - y[2] * z[1]) - x[1] * (y[0] * z[2] - y[2] * z[0]) + x[2] * (y[0] * z[1] - y[1] * z[0]);

test("launch star orientation follows the game's SpinDriverShootPath::calcInitPose", () => {
  // 2-point parabolic path: +Y aligns with initial launch tangent, +Z faces the landing orthogonalized to +Y.
  const pts2 = [P([5000, 3000, 0]), P([5000, 0, 0])];
  const f = flightOf([0, 0, 0], { type: "Bezier" }, pts2)!;
  const pose = launcherPose([0, 0, 0], { type: "Bezier" }, pts2)!;
  const p0 = f.at(0), p1 = f.at(0.01), d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], l = Math.hypot(...d);
  expect(far(pose.y, d.map((v) => v / l))).toBeLessThan(1e-6);
  expect(Math.abs(dot3(pose.x, pose.y))).toBeLessThan(1e-6);
  expect(Math.abs(dot3(pose.y, pose.z))).toBeLessThan(1e-6);
  expect(Math.abs(dot3(pose.x, pose.z))).toBeLessThan(1e-6);
  expect(det3(pose.x, pose.y, pose.z)).toBeCloseTo(1, 6);
  expect(pose.z[0]).toBeGreaterThan(0); expect(pose.z[1]).toBeLessThan(0); expect(Math.abs(pose.z[2])).toBeLessThan(1e-6);

  // Obj_arg5 rotates front around +Y by degrees (right-hand rule: +90 deg turns +Z onto +X).
  const turned = launcherPose([0, 0, 0], { type: "Bezier" }, pts2, 90)!;
  expect(far(turned.y, pose.y)).toBeLessThan(1e-6);
  expect(far(turned.z, pose.x)).toBeLessThan(1e-6);

  // 3-point path starting along +Z and turning toward +X.
  const pts3 = [P([0, 0, 0]), P([0, 0, 2000]), P([4000, 0, 2000])];
  const pose3 = launcherPose([0, 0, 0], { type: "Bezier" }, pts3)!;
  expect(far(pose3.y, [0, 0, 1])).toBeLessThan(1e-4);
  expect(far(pose3.z, [1, 0, 0])).toBeLessThan(1e-4);
  expect(far(pose3.x, [0, 1, 0])).toBeLessThan(1e-4);

  // Offset launch star eases onto point 0 and reports its offset.
  const off = flightOf([0, 500, 0], { type: "Bezier" }, pts3)!;
  expect(off.offset).toBeCloseTo(500, 6);
  const poseOff = launcherPose([0, 500, 0], { type: "Bezier" }, pts3)!;
  expect(poseOff.y[1]).toBeLessThan(0); // tilted down from [0,500,0] toward path at y=0

  // Collinear vertical & +Z paths use the MR::makeAxisVerticalZX fallback.
  const up = launcherPose([0, 0, 0], { type: "Bezier" }, [P([0, 0, 0]), P([0, 1000, 0]), P([0, 2000, 0])])!;
  expect(far(up.x, [1, 0, 0])).toBeLessThan(1e-6); expect(far(up.y, [0, 1, 0])).toBeLessThan(1e-6); expect(far(up.z, [0, 0, 1])).toBeLessThan(1e-6);
  const alongZ = launcherPose([0, 0, 0], { type: "Bezier" }, [P([0, 0, 0]), P([0, 0, 1000]), P([0, 0, 2000])])!;
  expect(far(alongZ.x, [0, 1, 0])).toBeLessThan(1e-6); expect(far(alongZ.y, [0, 0, 1])).toBeLessThan(1e-6); expect(far(alongZ.z, [1, 0, 0])).toBeLessThan(1e-6);

  // Empty or zero-length path returns null so callers fall back to raw rotation.
  expect(launcherPose([0, 0, 0], {}, [])).toBe(null);
  expect(launcherPose([0, 0, 0], {}, [P([0, 0, 0]), P([0, 0, 0])])).toBe(null);
});

test("parabolic fallback and point id ordering match the game", () => {
  // discrim <= 0: point 0 below point 1 along up -> a = -max, b = end + max (matches MR::calcParabolicFunctionParam).
  const f = flightOf([0, 0, 0], {}, [P([5000, 2000, 0]), P([5000, 5000, 0])])!;
  expect(far(f.at(0), [0, 0, 0])).toBeLessThan(1e-6);
  expect(far(f.at(1), [5000, 5000, 0])).toBeLessThan(1e-6);
  expect(f.at(0.5)[1]).toBeCloseTo(3000, 2);

  // Out-of-order point ids are sorted before computing the flight and curve.
  const ordered = [{ ...P([0, 0, 0]), id: 0 }, { ...P([0, 0, 2000]), id: 1 }, { ...P([4000, 0, 2000]), id: 2 }];
  const shuffled = [ordered[2], ordered[0], ordered[1]];
  const a = flightOf([0, 0, 0], { type: "Bezier" }, ordered)!, b = flightOf([0, 0, 0], { type: "Bezier" }, shuffled)!;
  expect(far(a.at(0.25), b.at(0.25))).toBeLessThan(1e-6);
  expect(far(a.at(1), b.at(1))).toBeLessThan(1e-6);
  expect(pathCurve({ type: "Bezier" }, shuffled, 8)).toEqual(pathCurve({ type: "Bezier" }, ordered, 8));
});

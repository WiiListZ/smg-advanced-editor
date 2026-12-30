// The collision: reading and writing it, changing its triangles, and finding the material under each one.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import { buildKCL, kclLookup, parseKCL } from "../web/js/formats/kcl.js";
import { buildPA, codesIn, FLOOR_CODES, newPA, paRow, parsePA } from "../web/js/formats/pa.js";
import { appendTriangles, boxOf, buildCollisionShape, COLLISION_SHAPES, collisionPieces, deleteTriangles, flipTriangles, isNothing, nothing, simplify } from "../web/js/editor/collision-shapes.js";
import { materialsUnder } from "../web/js/editor/collision-materials.js";

/** A flat floor of n × n squares, facing up. */
const floor = (n: number, size = 100, x0 = 0) => { const t: number[][][] = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = x0 + i * size, z = j * size; t.push([[x, 0, z], [x, 0, z + size], [x + size, 0, z]], [[x + size, 0, z], [x, 0, z + size], [x + size, 0, z + size]]); } return t; };
const verts = (t: number[][][]) => new Float32Array(t.flat(2)), near = (a: ArrayLike<number>, b: ArrayLike<number>, d = 0.6) => { expect(a.length).toBe(b.length); for (let i = 0; i < a.length; i++) expect(Math.abs(a[i] - b[i])).toBeLessThan(d); };

test("triangles and their types survive the file", () => {
  const t = floor(6), flags = Uint16Array.from(t, (_, i) => i % 5), k = parseKCL(buildKCL(verts(t), flags));
  expect(k.count).toBe(t.length); expect([...k.flags]).toEqual([...flags]);
  const corners = (v: ArrayLike<number>, i: number) => [0, 1, 2].map((c) => [0, 1, 2].map((a) => Math.round(v[i * 9 + c * 3 + a])).join()).sort().join(" "); for (let i = 0; i < k.count; i++) expect(corners(k.verts, i)).toBe(corners(verts(t), i));
});
test("the game finds the triangles around a point", () => {
  const data = buildKCL(verts(floor(20)), new Uint16Array(800)); for (const p of [[150, 1, 150], [1950, 1, 30], [1010, 1, 1530]]) { const found = kclLookup(data, p as any) as any; expect((found.tris || found).length).toBeGreaterThan(0); }
});
test("types: new combinations become new rows, known ones are used again", () => {
  const pa = newPA([{}]), ice = paRow(pa, { Floor_code: 5 }), again = paRow(pa, { Floor_code: 5 }), wall = paRow(pa, { Wall_code: 1 }); expect(ice).toBe(again); expect(wall).not.toBe(ice);
  const back = parsePA(buildPA(pa)); expect(back.rows[ice].Floor_code).toBe(5); expect(back.rows[wall].Wall_code).toBe(1); expect(codesIn(FLOOR_CODES, "smg1").length).toBeLessThan(codesIn(FLOOR_CODES, "smg2").length);
});
test("triangles are added, turned around and deleted", () => {
  const t = floor(2), k = { verts: verts(t), flags: new Uint16Array(t.length), count: t.length }, more: any = appendTriangles(k, [[[0, 50, 0], [0, 50, 10], [10, 50, 0]]] as any, 3); expect(more.count).toBe(9); expect(more.flags[8]).toBe(3);
  expect(deleteTriangles(more, [0, 1] as any).count).toBe(7); const f = flipTriangles(k, [0] as any); near(f.verts.subarray(3, 6), k.verts.subarray(6, 9)); expect(isNothing(nothing())).toBe(true); expect(isNothing(k)).toBe(false);
});
test("every shape gives triangles, and pieces are what is joined", () => {
  const at = [[0, 0, 0], [300, 0, 0], [300, 0, 200], [0, 0, 200]]; for (const [kind, info] of Object.entries(COLLISION_SHAPES) as any) { const n = Number.isFinite(info.points) ? info.points : 4, tris = buildCollisionShape(kind, (n === 2 ? [at[0], at[2]] : at.slice(0, n)) as any, { height: 200, segments: 12, eye: [0, 900, 0] } as any); expect(tris.length).toBeGreaterThan(0); expect(tris.flat(2).every(Number.isFinite)).toBe(true); }
  const two = [...floor(2), ...floor(2, 100, 5000)], k = { verts: verts(two), flags: new Uint16Array(two.length), count: two.length }; expect(collisionPieces(k as any, two.map((_, i) => i) as any).length).toBe(2);
  expect(boxOf(floor(4)).length).toBeGreaterThanOrEqual(10); expect(simplify(floor(12), 60).length).toBeLessThanOrEqual(80);
});
test("each triangle knows the material it lies on", () => {
  // Grass on the left half, stone on the right one, moss a little over part of the grass, and a wall far away with nothing under it.
  const parts = [["grass", floor(4)], ["stone", floor(4, 100, 400)], ["moss", floor(2).map((t) => t.map(([x, , z]) => [x, 2, z]))]] as [string, number[][][]][], mats = parts.map(([name]) => ({ name })), all = parts.flatMap(([, t]) => t), g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(verts(all), 3)); g.setIndex(all.flatMap((_, i) => [i * 3, i * 3 + 1, i * 3 + 2])); g.computeBoundingSphere(); let from = 0; const pickDraw = parts.map(([, t], i) => { const r = [from, { mat: mats[i] }]; from += t.length; return r; });
  const asset: any = { rest: g, pickDraw, model: { materials: mats }, bvh() { (g as any).boundsTree ??= new MeshBVH(g); return g; } }, solid = [...floor(4), ...floor(4, 100, 400), [[0, 5000, 0], [0, 5000, 100], [100, 5000, 0]]], k = { verts: verts(solid as any), count: solid.length }, m = materialsUnder(asset, k), of = (n: string) => m.list.find((x: any) => x.mat.name === n)?.tris.length;
  expect(of("grass")).toBe(32); expect(of("stone")).toBe(32); expect(of("moss")).toBe(8); expect(m.of[solid.length - 1]).toBe(-1); expect(materialsUnder(asset, k)).toBe(m);
});

import { expect, test } from "bun:test";
import * as THREE from "three";
import { writeBMD } from "../web/js/formats/j3dwrite.js";
import { ModelAsset, raycastTriangles } from "../web/js/editor/model-asset.js";
import { LightTable } from "../web/js/editor/tev.js";
import { pickLineSegments } from "../web/js/editor/viewport.js";
import { areaLines, gravityLines, volumeSpec } from "../web/js/editor/shapes.js";

function makeQuadBMD(y0: number, y1: number, z = 0) {
  return writeBMD({
    name: "TestQuad",
    materials: [{ name: "mat0" }],
    textures: [],
    meshes: [{
      material: 0,
      positions: [
        -30, y0, z, 30, y0, z, 30, y1, z,
        -30, y0, z, 30, y1, z, -30, y1, z,
      ],
      normals: [
        0, 0, 1, 0, 0, 1, 0, 0, 1,
        0, 0, 1, 0, 0, 1, 0, 0, 1,
      ],
      uvs: [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1],
    }],
  });
}

test("animated BCK model updates pickSphere, pickBox, and raycastLocal to live bone pose", () => {
  const lights = new LightTable();
  const asset = new ModelAsset("TestBunny", [{ path: "TestBunny.bmd", data: makeQuadBMD(0, 60) }], lights);

  // Rest pose sits at y in [0, 60].
  const restRay = new THREE.Ray(new THREE.Vector3(0, 30, 500), new THREE.Vector3(0, 0, -1));
  const jumpRay = new THREE.Ray(new THREE.Vector3(0, 150, 500), new THREE.Vector3(0, 0, -1));
  expect(asset.raycastLocal(restRay)).not.toBeNull();
  expect(asset.raycastLocal(jumpRay)).toBeNull();

  // Simulate a Wait.bck animation that translates the root joint up by +120 units (like a hopping Star Bunny).
  const fakeBck = {
    type: "bck", loop: 2, duration: 30,
    joints: [{
      s: [{ const: 1 }, { const: 1 }, { const: 1 }],
      r: [{ const: 0 }, { const: 0 }, { const: 0 }],
      t: [{ const: 0 }, { const: 120 }, { const: 0 }],
    }],
  };
  asset.anims.bck = fakeBck;
  asset.setPose(fakeBck, 15);

  const sphere = asset.pickSphere();
  expect(sphere).not.toBeNull();
  expect(jumpRay.intersectsSphere(sphere!)).toBe(true);
  expect(asset.pickBox().min.y).toBeCloseTo(120, 3);
  expect(asset.pickBox().max.y).toBeCloseTo(180, 3);

  // Clicking where the animated character is drawn hits; stale rest-pose space does not.
  const hit = asset.raycastLocal(jumpRay);
  expect(hit).not.toBeNull();
  expect(hit!.point.y).toBeCloseTo(150, 2);
  expect(asset.raycastLocal(restRay)).toBeNull();

  asset.dispose();
  lights.dispose();
});

test("spinning model raycasts against its rotated orientation", () => {
  const lights = new LightTable();
  const asset = new ModelAsset("Coin", [{ path: "Coin.bmd", data: makeQuadBMD(-30, 30, 0) }], lights);

  // At turn = PI/2, the quad lying in the XY plane rotates to lie in the YZ plane.
  asset.turn = Math.PI / 2;
  asset.setPose(null, 0);

  const sideRay = new THREE.Ray(new THREE.Vector3(200, 0, 15), new THREE.Vector3(-1, 0, 0));
  const hit = asset.raycastLocal(sideRay);
  expect(hit).not.toBeNull();
  expect(hit!.point.x).toBeCloseTo(0, 2);
  expect(hit!.point.z).toBeCloseTo(15, 2);

  asset.dispose();
  lights.dispose();
});

test("hidden BVA draw is skipped during picking", () => {
  const lights = new LightTable();
  const asset = new ModelAsset("HiddenTest", [{ path: "HiddenTest.bmd", data: makeQuadBMD(0, 60) }], lights);
  const ray = new THREE.Ray(new THREE.Vector3(0, 30, 500), new THREE.Vector3(0, 0, -1));
  expect(asset.raycastLocal(ray)).not.toBeNull();

  asset.draws[0].hidden = true;
  asset.poseStamp++;
  expect(asset.pickSphere()).toBeNull();
  expect(asset.raycastLocal(ray)).toBeNull();

  asset.dispose();
  lights.dispose();
});

test("giant area wireframe box does not steal clicks from an adjacent object", () => {
  // Giant Area/Gravity cube: 30,000 units deep, centered 15,000 units away, with a vertical edge at x=0, z=-1200.
  const pts = areaLines({ name: "CubeArea", scale_x: 30, scale_y: 30, scale_z: 30 });
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  const thin = new THREE.LineSegments(geom);
  // Area cube extends from [-500*scale, +500*scale] in X/Z and [0, 1000*scale] in Y.
  // Place box so its front-left vertical edge sits at (x=0, z=-1200) while its center is 15,000 units deeper!
  const pose = new THREE.Matrix4().makeTranslation(15000, -5000, -16200);

  // Typical 900px tall viewport with 50 deg FOV -> 7px angular tolerance.
  const maxTan = ((2 * Math.tan(50 * Math.PI / 360)) / 900) * 7;

  // Star Bunny standing 70 units to the right of the wireframe edge at (x=70, y=50, z=-1500).
  // Old threshold (c.center * 0.006 = ~125 units) wrongly stole this click!
  const bunnyDir = new THREE.Vector3(70, 50, -1500).normalize();
  const rayAtBunny = new THREE.Ray(new THREE.Vector3(0, 0, 0), bunnyDir);
  expect(pickLineSegments(rayAtBunny, thin, pose, maxTan, 1500)).toBeNull();

  // Clicking directly on the front-left vertical edge (x=0, y=50, z=-1200) still selects the Area box cleanly.
  const edgeDir = new THREE.Vector3(2, 50, -1200).normalize();
  const rayAtEdge = new THREE.Ray(new THREE.Vector3(0, 0, 0), edgeDir);
  const edgeHit = pickLineSegments(rayAtEdge, thin, pose, maxTan, 1500);
  expect(edgeHit).not.toBeNull();
  expect(edgeHit!.d).toBeCloseTo(1201, -1);

  // A wireframe edge behind a solid foreground object (maxDist = 1000) never beats the object.
  expect(pickLineSegments(rayAtEdge, thin, pose, maxTan, 1000)).toBeNull();

  geom.dispose();
});

test("raycastTriangles hits both front and back faces with accurate distance", () => {
  const pos = new Float32Array([-10, -10, 0, 10, -10, 0, 0, 10, 0]);
  const front = raycastTriangles(new THREE.Ray(new THREE.Vector3(0, 0, 100), new THREE.Vector3(0, 0, -1)), pos, 3);
  const back = raycastTriangles(new THREE.Ray(new THREE.Vector3(0, 0, -100), new THREE.Vector3(0, 0, 1)), pos, 3);
  expect(front?.distance).toBeCloseTo(100, 4);
  expect(back?.distance).toBeCloseTo(100, 4);
});

test("volumeSpec matches areaLines and gravityLines extents for all area shapes", () => {
  const bounds = (pts: number[]) => {
    const b = new THREE.Box3();
    for (let i = 0; i < pts.length; i += 3) b.expandByPoint(new THREE.Vector3(pts[i], pts[i + 1], pts[i + 2]));
    return b;
  };
  const unitBounds: Record<string, THREE.Box3> = {
    cube: new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1)),
    centre: new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1)),
    sphere: new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1)),
    cylinder: new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1)),
    bowl: new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 0, 1)),
    cone: new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1)),
  };

  for (const [kind, row] of [
    ["area", { name: "DeathArea", AreaShapeNo: 0, scale_x: 2, scale_y: 3, scale_z: 4 }],
    ["camarea", { name: "CubeCameraBox", AreaShapeNo: 1, scale_x: 2, scale_y: 3, scale_z: 4 }],
    ["area", { name: "WaterSphere", AreaShapeNo: 2, scale_x: 2.5, scale_y: 1, scale_z: 1 }],
    ["area", { name: "WaterCylinder", AreaShapeNo: 3, scale_x: 1.5, scale_y: 2, scale_z: 1 }],
    ["area", { name: "TestBowl", AreaShapeNo: 4, scale_x: 2, scale_y: 1, scale_z: 1 }],
    ["gravity", { name: "GlobalPlaneGravityInBox", scale_x: 2, scale_y: 3, scale_z: 4 }],
    ["gravity", { name: "GlobalCubeGravity", scale_x: 2, scale_y: 3, scale_z: 4 }],
    ["gravity", { name: "GlobalCylinderGravityInCylinder", scale_x: 2, scale_y: 3, scale_z: 1 }],
    ["gravity", { name: "GlobalConeGravity", scale_x: 2, scale_y: 3, scale_z: 2 }],
    ["gravity", { name: "GlobalSphereGravity", scale_x: 2, scale_y: 2, scale_z: 2, Range: 400 }],
  ] as const) {
    const spec = volumeSpec(kind, row)!;
    expect(spec).not.toBeNull();
    const lines = kind === "gravity" ? gravityLines(row, null, false) : areaLines(row);
    const lb = bounds(lines);
    const s = new THREE.Vector3(...spec.scale);
    const ub = unitBounds[spec.shape];
    expect(ub.min.clone().multiply(s).distanceTo(lb.min)).toBeLessThan(2);
    expect(ub.max.clone().multiply(s).distanceTo(lb.max)).toBeLessThan(2);
  }
});

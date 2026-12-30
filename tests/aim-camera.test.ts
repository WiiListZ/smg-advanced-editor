import { expect, test } from "bun:test";
import * as THREE from "three";
import { aimCamera, cameraPose, retype } from "../web/js/core/cameras.js";
import { closer, orbit, slide } from "../web/js/core/cutscene-shots.js";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), zone = new THREE.Matrix4().makeRotationY(0.7).setPosition(3000, 200, -900);
const stand = { mario: V(100, 50, -200), up: V(0, 1, 0), front: V(0, 0, 1), zone }, blank = { camtype: "", fovy: 45, "woffset.X": 0, "woffset.Y": 100, "woffset.Z": 0, "wpoint.X": 0, "wpoint.Y": 0, "wpoint.Z": 0, "axis.X": 0, "axis.Y": 0, "axis.Z": 0, "up.X": 0, "up.Y": 1, "up.Z": 0, angleA: 0, angleB: 0, dist: 1200, num1: 0 };
const make = (type: string) => retype(blank, type, stand, V(900, 700, 800)) as any, near = (a: THREE.Vector3, b: THREE.Vector3, d: number) => expect(a.distanceTo(b)).toBeLessThan(d);

test("a camera that stands still shows exactly the view it is given", () => {
  const row = make("CAM_TYPE_POINT_FIX"); let view: any = cameraPose(row, stand); for (const v of [orbit(view, 0.2, 0.1), slide(view, 0.15, -0.1), closer(view, 0.6)]) { const next = { ...row, ...aimCamera(row, stand, v) }, p: any = cameraPose(next, stand); near(p.eye, v.eye, 4); near(p.target, v.target, 2); expect(next.camtype).toBe("CAM_TYPE_POINT_FIX"); }
});

test("a camera that follows Mario goes round him, slides and comes closer, and still follows him", () => {
  const row = make("CAM_TYPE_XZ_PARA"), view: any = cameraPose(row, stand);
  for (const v of [orbit(view, 0.2, 0.08), slide(view, 0.1, -0.1), closer(view, 0.7)]) {
    const next = { ...row, ...aimCamera(row, stand, v) }, p: any = cameraPose(next, stand); near(p.eye, v.eye, 6); near(p.target, v.target, 3);
    // Mario walks: the camera goes along by just as much.
    const by = V(400, 30, -700), later: any = cameraPose(next, { ...stand, mario: stand.mario.clone().add(by) }); near(later.eye, p.eye.clone().add(by), 1); near(later.target, p.target.clone().add(by), 1);
  }
});

test("a camera that turns to Mario from one place is moved to another place", () => {
  const row = make("CAM_TYPE_EYEPOS_FIX"), view: any = cameraPose(row, stand), v = orbit(view, -0.3, 0), next = { ...row, ...aimCamera(row, stand, v) }, p: any = cameraPose(next, stand); near(p.eye, v.eye, 3); near(p.target, v.target, 3);
  const later: any = cameraPose(next, { ...stand, mario: stand.mario.clone().add(V(500, 0, 0)) }); near(later.eye, p.eye, 1);
});

test("types that only the game can place are left alone", () => { expect(aimCamera({ ...blank, camtype: "CAM_TYPE_RAIL_FOLLOW" }, stand, { eye: V(0, 0, 0), target: V(1, 0, 0) } as any)).toBeNull(); });

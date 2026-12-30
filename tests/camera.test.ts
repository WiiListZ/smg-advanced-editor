import { expect, test } from "bun:test";
import * as THREE from "three";
import { FlyCamera } from "../web/js/editor/fly-camera.js";

function makeFly() {
  const listeners = new Map<string, ((e: any) => void)[]>();
  const add = (map: Map<string, ((e: any) => void)[]>) => (type: string, fn: (e: any) => void) => {
    if (!map.has(type)) map.set(type, []);
    map.get(type)!.push(fn);
  };
  const winListeners = new Map<string, ((e: any) => void)[]>();
  const docListeners = new Map<string, ((e: any) => void)[]>();
  (globalThis as any).window = { addEventListener: add(winListeners), innerWidth: 1280, innerHeight: 720 };
  (globalThis as any).document = { addEventListener: add(docListeners), pointerLockElement: null, hasFocus: () => true, exitPointerLock() {} };
  const el = {
    clientHeight: 720,
    style: { cursor: "" },
    addEventListener: add(listeners),
    focus() {},
    setPointerCapture() {},
    releasePointerCapture() {},
    hasPointerCapture: () => false,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
  };
  const cam = new THREE.PerspectiveCamera(50, 1280 / 720, 5, 5e6);
  let changes = 0;
  const fly = new FlyCamera(cam, el, () => { changes++; });
  return { fly, cam, el, listeners, winListeners, changes: () => changes };
}

const forward = (cam: THREE.Camera) => new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
const right = (cam: THREE.Camera) => new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
const camUp = (cam: THREE.Camera) => new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);

test("free look pitches smoothly past straight down and underneath without pole lock or roll", () => {
  const { fly, cam } = makeFly();
  fly.put(new THREE.Vector3(0, 0, 1000), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0));
  expect(forward(cam).z).toBeCloseTo(-1, 5);

  // Drag downward continuously past -90° straight down until looking back underneath (~-135°).
  for (let i = 0; i < 40; i++) fly.look(0, 20);
  const f = forward(cam);
  expect(f.z).toBeGreaterThan(0.5); // crossed past straight down (z flipped from -1 to +)
  expect(camUp(cam).y).toBeLessThan(0); // smoothly upside down
  expect(Math.abs(right(cam).dot(fly.up))).toBeLessThan(1e-5); // zero sideways roll

  // When upside down, moving the mouse right (x > 0) turns camera forward toward screen-right (+right).
  const before = forward(cam).clone(), rBefore = right(cam).clone();
  fly.look(40, 0);
  const delta = forward(cam).clone().sub(before);
  expect(delta.dot(rBefore)).toBeGreaterThan(0.05);
  expect(Math.abs(right(cam).dot(fly.up))).toBeLessThan(1e-5);
});

test("orbit swings freely underneath a target and never freezes at the pole", () => {
  const { fly, cam } = makeFly();
  fly.put(new THREE.Vector3(0, 0, 2000), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0));
  // Orbit straight over the top and down underneath.
  for (let i = 0; i < 30; i++) fly.orbit(0, -15);
  expect(cam.position.y).toBeLessThan(0); // moved underneath target
  expect(cam.position.distanceTo(fly.target)).toBeCloseTo(2000, 1);
  expect(Math.abs(right(cam).dot(fly.up))).toBeLessThan(1e-5);

  // Even starting from looking straight down (exact pole), looking or orbiting moves cleanly.
  fly.put(new THREE.Vector3(0, 2000, 0), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0));
  const atPole = forward(cam).clone();
  expect(atPole.y).toBeCloseTo(-1, 5);
  fly.look(0, 40);
  expect(forward(cam).distanceTo(atPole)).toBeGreaterThan(0.1);
  expect(Number.isFinite(cam.quaternion.x)).toBe(true);
});

test("focus on a tilted or degenerate object keeps horizon level and camera movable", () => {
  const { fly, cam } = makeFly();
  fly.focus(new THREE.Vector3(100, 200, 300), 500, new THREE.Vector3(0.6, 0.7, 0.4).normalize());
  fly.finish();
  expect(fly.up.distanceTo(new THREE.Vector3(0, 1, 0))).toBeLessThan(1e-6);
  expect(Math.abs(right(cam).y)).toBeLessThan(1e-5);

  // Zero / NaN up vector never corrupts fly.up.
  fly.put(new THREE.Vector3(0, 500, 1000), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0));
  expect(fly.up.length()).toBeCloseTo(1, 5);
  fly.look(20, 20);
  expect(Number.isFinite(cam.quaternion.w)).toBe(true);
});

test("pointercancel and blur release active drag cleanly", () => {
  const { fly, listeners, winListeners } = makeFly();
  const down = listeners.get("pointerdown")![0];
  down({ button: 2, buttons: 2, pointerId: 1, clientX: 100, clientY: 100, preventDefault() {} });
  expect(fly.active).toBe(true);
  winListeners.get("blur")![0]({});
  expect(fly.active).toBe(false);

  down({ button: 2, buttons: 2, pointerId: 2, clientX: 100, clientY: 100, preventDefault() {} });
  expect(fly.active).toBe(true);
  listeners.get("pointercancel")![0]({});
  expect(fly.active).toBe(false);
});

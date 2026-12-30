// Models with bones and animations: what the game would show has to be what the file shows, corner by corner.
import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { modelOf, toGameModel } from "../web/js/editor/model-import.js";
import { matchJoints, posedCorners } from "../web/js/editor/model-rig.js";
import { jointMatrices, parseJ3D, poseMatrices, poseVertices } from "../web/js/formats/j3d.js";
import { bckLocal, evalTrack, parseAnim } from "../web/js/formats/j3danim.js";
import { fitTrack, nearAngles } from "../web/js/formats/j3danim-fit.js";
import { addJoints, matrixGroups } from "../web/js/formats/j3dwrite.js";
import { newBCK, buildBCK } from "../web/js/formats/j3danim-write.js";
import { buildRARC } from "../web/js/formats/rarc.js";
import { aroundModel, replaceModel } from "../web/js/core/new-model.js";
import { disk, open } from "./disk";

const mat = (name: string) => new THREE.MeshStandardMaterial({ name }), Q = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const quats = (...e: [number, number, number][]) => e.flatMap(([x, y, z]) => Q(x, y, z).toArray());
/** An arm of four bones, bent by an animation, hanging in groups that are moved, turned and made bigger. */
function arm() {
  const g = new THREE.CylinderGeometry(0.3, 0.3, 4, 8, 12), n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const y = g.attributes.position.getY(i) + 2, b = Math.min(2, Math.floor(y)), w = Math.min(1, y - b); si.set([b, b + 1, 0, 0], i * 4); sw.set([1 - w, w, 0, 0], i * 4); }
  g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
  const bones = [0, 1, 2, 3].map((i) => { const b = new THREE.Bone(); b.name = `Bone ${i}`; b.position.set(0, i ? 1 : -2, 0); return b; }); bones.slice(1).forEach((b, i) => bones[i].add(b)); bones[0].quaternion.copy(Q(0, 0.4, 0)); bones[1].quaternion.copy(Q(0, -0.4, 0));
  const scene = new THREE.Group(), armature = new THREE.Group(); armature.name = "Armature"; armature.scale.setScalar(0.5); armature.quaternion.copy(Q(-Math.PI / 2, 0, 0)); armature.position.set(1, 2, 3); scene.add(armature); armature.add(bones[0]);
  const mesh = new THREE.SkinnedMesh(g, mat("Skin")); mesh.name = "Arm"; armature.add(mesh); scene.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));
  const clip = new THREE.AnimationClip("Armature|Wave", 1.5, [new THREE.QuaternionKeyframeTrack("Bone_1.quaternion".replace("_", " "), [0, 0.75, 1.5], quats([0, -0.4, 0], [1.2, 0.3, 0.2], [0, -0.4, 0])), new THREE.QuaternionKeyframeTrack("Bone 2.quaternion", [0, 0.5, 1, 1.5], quats([0, 0, 0], [0, 0, 1.4], [0.5, 0, -1], [0, 0, 0])), new THREE.VectorKeyframeTrack("Bone 0.position", [0, 0.75, 1.5], [0, -2, 0, 0.5, -1, 0, 0, -2, 0]), new THREE.VectorKeyframeTrack("Bone 3.scale", [0, 0.75, 1.5], [1, 1, 1, 2, 2, 2, 1, 1, 1])]);
  return { scene, mesh, clips: [clip] };
}
/** Whole parts that move without bones: a wheel turning all the way round on a lift with an uneven size. */
function lift() {
  const scene = new THREE.Group(), base = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 4), mat("Stone")), plate = new THREE.Mesh(new THREE.BoxGeometry(2, 0.5, 2), mat("Wood")), hub = new THREE.Group(), wheel = new THREE.Mesh(new THREE.TorusGeometry(1, 0.2, 6, 12), mat("Iron")); base.name = "Base"; plate.name = "Plate"; hub.name = "Hub"; wheel.name = "Wheel";
  plate.scale.set(1.5, 1, 0.8); plate.position.set(0, 1, 0); hub.position.set(0, 1, 0); hub.quaternion.copy(Q(0.3, 0, 0)); scene.add(base, plate); plate.add(hub); hub.add(wheel); scene.updateMatrixWorld(true);
  const turn = [0, 1, 2, 3, 4].map((i) => [0, 0, i * Math.PI / 2] as [number, number, number]);
  return { scene, base, plate, wheel, clips: [new THREE.AnimationClip("Go", 2, [new THREE.VectorKeyframeTrack("Plate.position", [0, 1, 2], [0, 1, 0, 0, 3, 0, 0, 1, 0]), new THREE.QuaternionKeyframeTrack("Wheel.quaternion", [0, 0.5, 1, 1.5, 2], quats(...turn))])] };
}
/** The corners of all triangles as three.js shows them at a moment, made as big as in the game. */
function shown(scene: THREE.Object3D, clip: THREE.AnimationClip, time: number, scale: number) {
  const mixer = new THREE.AnimationMixer(scene), a = mixer.clipAction(clip); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.play(); mixer.setTime(time); scene.updateMatrixWorld(true); const out: number[] = [], v = new THREE.Vector3();
  scene.traverse((o: any) => { if (!o.isMesh) return; const g = o.geometry; for (let i = 0; i < g.index.count; i++) { const x = g.index.getX(i); if (o.isSkinnedMesh) { o.skeleton.update(); v.fromBufferAttribute(g.attributes.position, x); o.applyBoneTransform(x, v); } else v.fromBufferAttribute(g.attributes.position, x); v.applyMatrix4(o.matrixWorld).multiplyScalar(scale); out.push(v.x, v.y, v.z); } }); mixer.stopAllAction(); scene.updateMatrixWorld(true); return out;
}
/** The same from the files made for the game. Triangles come in another order there: both are sorted. */
function inGame(bmd: Uint8Array, bck: Uint8Array | null, frame: number) {
  const m = parseJ3D(bmd), a = bck && parseAnim(bck), M = poseMatrices(m, jointMatrices(m, a ? bckLocal(a, frame) : null)), out: number[] = []; for (const s of m.shapes) { const p = new Float32Array(s.count * 3); poseVertices({ ...s, normal: null }, M, p, null); for (let i = 0; i < p.length; i += 9) out.push(...p.subarray(i, i + 3), ...p.subarray(i + 6, i + 9), ...p.subarray(i + 3, i + 6)); } return out;
}
/** For every corner of one the nearest of the other: how far they are apart at most. */
function apart(a: number[], b: number[]) { expect(a.length).toBe(b.length); let worst = 0; for (let i = 0; i < a.length; i += 3) { let near = Infinity; for (let k = 0; k < b.length; k += 3) near = Math.min(near, Math.hypot(a[i] - b[k], a[i + 1] - b[k + 1], a[i + 2] - b[k + 2])); worst = Math.max(worst, near); } return worst; }

describe("models with bones and animations", () => {
  test("a bent arm is where the file has it, at every moment", () => {
    const { scene, clips } = arm(), s = modelOf(scene, clips); expect(s.rig!.joints.map((j: any) => j.name)).toEqual(["Bone_0", "Bone_1", "Bone_2", "Bone_3"]); expect(s.rig!.clips.map((c: any) => [c.name, c.frames, c.loop])).toEqual([["Wave", 90, true]]);
    const clip = s.rig!.clips[0], made = toGameModel(s, "Arm", { scale: 100, bones: true, clip }), bck = made.rig!.bck(clip), m = parseJ3D(made.bmd); expect(m.joints.length).toBe(5); expect(m.joints.map((j: any) => j.parent)).toEqual([-1, 0, 1, 2, 3]); expect(m.envelopes.length).toBeGreaterThan(3); expect(m.drawMatrices.filter((d: any) => d.weighted).length).toBe(m.envelopes.length * 2);
    for (const f of [0, 13, 45, 60, 90]) expect(apart(shown(scene, clips[0], f / 60, 100), inGame(made.bmd, bck, f))).toBeLessThan(0.8);
    expect(apart(shown(scene, clips[0], 0, 100), [...made.verts])).toBeLessThan(0.05); expect(bck.length).toBeLessThan(6000);
  });
  test("parts that move without bones, one of them with an uneven size", () => {
    const { scene, clips } = lift(), s = modelOf(scene, clips), clip = s.rig!.clips[0], made = toGameModel(s, "Lift", { scale: 50, bones: true, clip }), bck = made.rig!.bck(clip); expect(s.rig!.joints.map((j: any) => j.name)).toEqual(["Plate", "Wheel"]); expect(s.rig!.carrier).toBe(-1);
    for (const f of [0, 7, 30, 61, 90, 119, 120]) expect(apart(shown(scene, clips[0], f / 60, 50), inGame(made.bmd, bck, f))).toBeLessThan(0.4);
    // The wheel turns once: its angle goes on instead of jumping back.
    const a = parseAnim(bck), z = a.joints[2].r[2]; let last = evalTrack(z, 0, 0); for (let f = 1; f <= 120; f++) { const now = evalTrack(z, f, 0); expect(Math.abs(now - last)).toBeLessThan(0.2); last = now; }
  });
  test("it can be turned, moved and made bigger", () => {
    const { scene, clips } = arm(), s = modelOf(scene, clips), clip = s.rig!.clips[0], made = toGameModel(s, "Arm", { scale: 40, turn: [90, 0, 0], place: "ground", bones: true, clip }), still = toGameModel(s, "Arm", { scale: 40, turn: [90, 0, 0], place: "ground" }); expect(parseJ3D(still.bmd).joints.length).toBe(1);
    expect(apart([...still.verts], inGame(made.bmd, null, 0))).toBeLessThan(0.05); expect(apart([...still.verts], inGame(still.bmd, null, 0))).toBeLessThan(0.05);
  });
  test("a collision goes with the part that carries all of it", () => {
    const { scene, plate, wheel } = lift(); scene.remove(scene.children[0]); const go = new THREE.AnimationClip("Go", 2, [new THREE.VectorKeyframeTrack("Plate.position", [0, 1, 2], [0, 1, 0, 0, 3, 0, 0, 1, 0])]), s = modelOf(scene, [go]); expect(plate.name + wheel.name).toBe("PlateWheel"); expect(s.rig!.joints[s.rig!.carrier].name).toBe("Plate");
    const clip = s.rig!.clips[0], made = toGameModel(s, "Lift", { scale: 50, bones: true, clip, carried: true }), m = parseJ3D(made.bmd), no = m.joints.findIndex((j: any) => j.name === "Move"); expect(no).toBe(1); const W = jointMatrices(m, bckLocal(parseAnim(made.rig!.bck(clip)), 60))[no], out: number[] = [], t = made.touch; for (let i = 0; i < t.length; i += 3) out.push(...[0, 4, 8].map((r) => W[r] * t[i] + W[r + 1] * t[i + 1] + W[r + 2] * t[i + 2] + W[r + 3]));
    expect(apart(shown(scene, go, 1, 50), out)).toBeLessThan(0.4); expect(parseJ3D(toGameModel(s, "Lift", { scale: 50, bones: true, clip }).bmd).joints.some((j: any) => j.name === "Move")).toBe(false);
  });
  test("the joints of a model of the game are taken over, and its animations fit", () => {
    // The same arm comes back from another program with other axes in its bones.
    const first = arm(), a = modelOf(first.scene, first.clips), old = parseJ3D(toGameModel(a, "Arm", { scale: 100, bones: true }).bmd), oldMove = toGameModel(a, "Arm", { scale: 100, bones: true }).rig!.bck(a.rig!.clips[0]);
    const back = arm(); back.scene.updateMatrixWorld(true); const b = modelOf(back.scene, back.clips); expect(matchJoints(b.rig, old)).toEqual([1, 2, 3, 4]); const made = toGameModel(b, "Arm", { scale: 100, bones: true, like: old, clip: b.rig!.clips[0] }), m = parseJ3D(made.bmd); expect(m.joints.map((j: any) => j.name)).toEqual(old.joints.map((j: any) => j.name));
    for (const f of [0, 20, 45]) { expect(apart(shown(first.scene, first.clips[0], f / 60, 100), inGame(made.bmd, oldMove, f))).toBeLessThan(0.9); expect(apart(shown(first.scene, first.clips[0], f / 60, 100), inGame(made.bmd, made.rig!.bck(b.rig!.clips[0]), f))).toBeLessThan(0.9); }
    const other = lift(); expect(matchJoints(modelOf(other.scene, other.clips).rig, old)).toBeNull();
  });
  test("nothing moves in a file without bones and animations", () => { const { scene } = lift(); expect(modelOf(scene, []).rig).toBeNull(); });
  test("groups of triangles need ten matrices at most, and none is lost", () => {
    let seed = 7; const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8, follow = Array.from({ length: 3000 }, () => next() % 60), groups = matrixGroups(follow.length, (i) => follow[i]); expect(groups.flatMap((g) => g.tris).sort((a, b) => a - b)).toEqual(Array.from({ length: 1000 }, (_, i) => i)); for (const g of groups) { expect(g.matrices.length).toBeLessThanOrEqual(10); for (const t of g.tris) for (let k = 0; k < 3; k++) expect(g.matrices).toContain(follow[t * 3 + k]); }
  });
  test("few keys follow a movement closely", () => {
    const v = Array.from({ length: 241 }, (_, i) => Math.sin(i / 240 * Math.PI * 4) * 10), t = fitTrack(v, 0.01, { loop: true }) as any; expect(t.keys.length).toBeLessThan(40); v.forEach((x, i) => expect(Math.abs(evalTrack(t, i, 0) - x)).toBeLessThan(0.0101)); expect(fitTrack([3, 3, 3], 0.1)).toEqual({ const: 3 });
    const e = nearAngles([3.1, 0.2, -3.1], [-3.1, 0.2, 3.1]); expect(e[0]).toBeCloseTo(3.1 - Math.PI * 2); expect(e[2]).toBeCloseTo(-3.1 + Math.PI * 2);
  });
  test("the corners of a pose are those the file is written with", () => { const { scene, clips } = arm(), s = modelOf(scene, clips), made = toGameModel(s, "Arm", { scale: 100, bones: true, clip: s.rig!.clips[0] }), r = made.rig!; expect(apart([...posedCorners(r, r.pose(s.rig!.clips[0], 45))], shown(scene, clips[0], 0.75, 100))).toBeLessThan(0.7); });
});
describe("another model for an object of the game", () => {
  const arc = (files: Record<string, Uint8Array>) => buildRARC({ root: "x", compressed: false, keepSync: false, folders: [], files: Object.entries(files).map(([path, data]) => ({ path, data, flags: 0x11, id: 0 })) } as any), a = arm(), s = modelOf(a.scene, a.clips), old = toGameModel(s, "Bee", { scale: 100, bones: true }), move = old.rig!.bck(s.rig!.clips[0]);
  const box = () => { const l = lift(), m = modelOf(l.scene, l.clips); return { m, clip: m.rig!.clips[0], made: toGameModel(m, "Bee", { scale: 50, bones: true, clip: m.rig!.clips[0] }) }; }, model = (doc: any) => parseJ3D(doc.files.find((f: any) => /\.b[dm][ld]$/.test(f.path)).data) as any;
  const game = () => open(disk({ "ObjectData/Bee.arc": arc({ "Bee.bmd": old.bmd, "Wait.bck": move, "Fly.bck": move }), "ObjectData/BeeLow.arc": arc({ "BeeLow.bmd": old.bmd }), "ObjectData/BeeMiddle.arc": arc({ "BeeMiddle.bmd": old.bmd }), "ObjectData/Beetle.arc": arc({ "Beetle.bmd": old.bmd }) }));
  test("the joints that the code of the game looks for stay, at their place", async () => {
    const g = await game(), doc = await g.archive("ObjectData/Bee.arc"), { clip, made } = box(); replaceModel(g, doc, "Bee", made.bmd, null, undefined, { ...(await aroundModel(g, "Bee")), moves: { "Wait.bck": made.rig!.bck(clip) } } as any);
    const m = model(doc), was = parseJ3D(old.bmd) as any, own = (parseJ3D(made.bmd) as any).joints.length, W = jointMatrices(m), O = jointMatrices(was); expect(m.joints.slice(0, own).map((j: any) => j.name)).toEqual(made.rig!.joints.map((j: any) => j.name));
    for (const [i, j] of was.joints.entries()) { const k = m.joints.findIndex((x: any) => x.name === j.name); expect(k).toBeGreaterThanOrEqual(0); if (k >= own) for (let n = 0; n < 12; n++) expect(Math.abs(W[k][n] - O[i][n])).toBeLessThan(n % 4 === 3 ? 0.05 : 1e-3); }
    // Its animations know the new joints: the ones it brought move as before, the others stand still for as long.
    for (const f of [0, 30, 77]) expect(apart(inGame(made.bmd, made.rig!.bck(clip), f), inGame(doc.file("Bee.bmd").data, doc.file("Wait.bck").data, f))).toBeLessThan(0.01); const fly = parseAnim(doc.file("Fly.bck").data); expect(fly.joints).toHaveLength(m.joints.length); expect(fly.duration).toBe(parseAnim(move).duration);
  });
  test("what is shown from far away changes with it, and all of it is one step", async () => {
    const g = await game(), doc = await g.archive("ObjectData/Bee.arc"), around = await aroundModel(g, "Bee"), low = await g.archive("ObjectData/BeeLow.arc"), { made } = box(); expect(around.far.map((f: any) => f.name)).toEqual(["BeeMiddle", "BeeLow"]); expect((await aroundModel(g, "Beetle")).far).toEqual([]);
    replaceModel(g, doc, "Bee", made.bmd, null, undefined, around as any); const names = (d: any) => [model(d).joints, model(d).materials].map((l) => l.map((x: any) => x.name)); expect(names(low)).toEqual(names(doc)); expect(names(low)[1]).toEqual(["Stone", "Wood", "Iron"]);
    // A second model does not collect the joints of the first.
    const { made: flat } = { made: toGameModel(modelOf(lift().scene, []), "Bee", { scale: 50 }) }; replaceModel(g, doc, "Bee", flat.bmd, null, undefined, (await aroundModel(g, "Bee")) as any); expect(model(doc).joints.map((j: any) => j.name).sort()).toEqual([...new Set(["Bee", ...(parseJ3D(old.bmd) as any).joints.map((j: any) => j.name)])].sort());
    g.history.undo(); g.history.undo(); expect(names(low)[0]).toEqual((parseJ3D(old.bmd) as any).joints.map((j: any) => j.name)); expect(g.history.undoStack).toHaveLength(0);
  });
  test("a model without bones can hold joints too", () => { const flat = toGameModel(modelOf(lift().scene, []), "Box", { scale: 1 }).bmd, m = parseJ3D(addJoints(flat, [{ name: "Center", scale: [1, 1, 1], rotation: [0, 0, 0], translation: [0, 70, 0] }])) as any; expect(m.joints.map((j: any) => [j.name, j.parent])).toEqual([["Box", -1], ["Center", 0]]); expect(m.draws.length).toBe((parseJ3D(flat) as any).draws.length); expect(buildBCK(newBCK(m.joints) as any).length).toBeGreaterThan(0); });
});

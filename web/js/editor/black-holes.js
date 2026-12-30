// What the 3D view adds to the black holes: the specks they draw in, the place where they swallow, and
// Mario being swallowed when asked to show it. The rules are in core/black-hole.js.
import * as THREE from 'three';
import { EFFECT, GONE, HIDDEN, MOST, SPECK, Suction, Swallowed, holeEdge, holeLook, holeReach } from '../core/black-hole.js';
import { HOLE_COLOR } from '../data/colors.js';

const BALL = new THREE.SphereGeometry(1, 40, 24), BOX = new THREE.BoxGeometry(2, 2, 2), V = () => new THREE.Vector3();
const FILL = { '': 0.07, hover: 0.11, selected: 0.16 }, fills = {}, NEAR = 1000, FALL = /(^|\/)dieblackhole\.bck$/i;
const fill = (state) => (fills[state] ??= new THREE.MeshBasicMaterial({ color: HOLE_COLOR, transparent: true, opacity: FILL[state], depthWrite: false }));
// A speck is a square that faces the camera, white and round, added to what is behind it.
const speckMaterial = () => new THREE.ShaderMaterial({
  vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aSpeck; varying vec2 vAt;
void main() { vAt = position.xy; float grow = length(modelMatrix[0].xyz); vec4 mvPosition = viewMatrix * modelMatrix[3]; mvPosition.xyz += (aSpeck.xyz + position * aSpeck.w * ${SPECK.toFixed(2)}) * grow; gl_Position = projectionMatrix * mvPosition;
#include <logdepthbuf_vertex>
}`,
  fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vAt;
void main() { float r = length(vAt); if (r >= 1.0) discard;
#include <logdepthbuf_fragment>
gl_FragColor = vec4(1.0, 1.0, 1.0, pow(1.0 - r, 1.5)); }`,
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor,
});

export class BlackHoles {
  constructor(view) {
    this.view = view; this.list = []; this.shown = true; this.time = null; this.suction = null; this.show = null;
    this.specks = new THREE.Group(); view.scene.add(this.specks); this.areas = new THREE.Group(); view.front.add(this.areas);
  }
  /** The black holes on the screen now. */
  set(list) {
    this.list = list; for (const g of [this.specks, this.areas]) g.clear();
    if (this.show && !list.some((e) => e.key === this.show.key)) this.stop();
    if (!list.length) return; this.#ready();
    for (const e of list) {
      const s = new THREE.Mesh(this.quads, this.material); s.frustumCulled = false; s.matrixAutoUpdate = false; s.renderOrder = 2500; s.raycast = () => {}; s.userData.entry = e; this.specks.add(s);
      const half = !!holeReach(e.row).half, a = new THREE.Mesh(half ? BOX : BALL, fill('')); a.matrixAutoUpdate = false; a.renderOrder = 3900; a.raycast = () => {}; a.userData.entry = e; this.areas.add(a); this.place(e);
    }
    this.highlight();
  }
  #ready() {
    if (this.suction) return; this.suction = new Suction();
    const g = this.quads = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = new THREE.InstancedBufferAttribute(this.suction.at, 4); this.at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aSpeck', this.at); g.instanceCount = this.suction.count; this.material = speckMaterial();
  }
  /** Puts what belongs to a black hole where it is, or where it is being pulled to. */
  place(e, row = e.row, pose = e.pose) {
    const { radius, half } = holeReach(row), size = half ? V().fromArray(half) : V().setScalar(radius);
    for (const m of this.areas.children) if (m.userData.entry === e) { m.matrix.copy(pose).scale(size.max(V().setScalar(1e-3))); m.matrixWorld.copy(m.matrix); }
    for (const m of this.specks.children) if (m.userData.entry === e) { m.matrix.makeTranslation(...V().setFromMatrixPosition(pose)).scale(V().setScalar(Math.max(1e-3, holeLook(row) * EFFECT))); m.matrixWorld.copy(m.matrix); }
  }
  highlight() {
    for (const m of this.areas.children) {
      const k = m.userData.entry.key;
      const st = !this.view.highlightFill ? '' : this.view.highlightSelected !== false && this.view.selection.has(k) ? 'selected' : this.view.highlightHover !== false && this.view.hover === k ? 'hover' : '';
      m.material = fill(st);
    }
  }
  /** Goes on with the animations. time: in frames. Returns whether there is something new to draw. */
  update(time) {
    const n = this.time === null || time < this.time ? 0 : Math.min(6, Math.floor(time) - Math.floor(this.time)); this.time = time;
    if (!n || !this.list.length) return false;
    for (let i = 0; i < n; i++) this.suction.step(); this.at.needsUpdate = true; this.quads.instanceCount = this.suction.count; return true;
  }

  // ---- Mario being swallowed ---------------------------------------------------------------------------
  /** Shows Mario caught at the edge of the place where one swallows, or as near as he can still be seen. */
  async swallow(e) {
    this.stop(); const { library } = this.view, job = this.job = {}, [assets, anims] = await Promise.all([library.copies('Mario'), library.game.peek('ObjectData/MarioAnime.arc').catch(() => null)]);
    if (this.job !== job || !this.list.includes(e) || !assets.length) { assets.forEach((a) => a.dispose()); return false; }
    const fall = anims?.files.find((f) => FALL.test(f.path)); if (fall) assets[0].play('bck', fall);
    await this.view.prepare(assets.flatMap((a) => a.toGroup().children)); if (this.job !== job) { assets.forEach((a) => a.dispose()); return false; }
    const cam = this.view.camera, q = cam.quaternion, hole = V().setFromMatrixPosition(e.pose), back = V().set(0, 0, 1).applyQuaternion(q);
    // From the side the person can see: right of the middle, a little above it and towards the camera.
    const out = V().set(0.85, 0.35, 0.25).normalize().applyQuaternion(q), own = out.clone().transformDirection(e.pose.clone().invert()), from = hole.clone().addScaledVector(out, Math.min(NEAR, holeEdge(e.row, own.toArray())));
    const up = V().set(0, 1, 0).transformDirection(e.pose), face = back.clone().addScaledVector(up, -back.dot(up)); if (face.lengthSq() < 1e-4) face.set(0, 0, 1).transformDirection(e.pose); face.normalize();
    const group = new THREE.Group(); for (const a of assets) group.add(a.toGroup()); group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(up, face), up, face)); this.view.scene.add(group);
    this.show = { key: e.key, group, assets, frames: 0, run: new Swallowed({ hole: hole.toArray(), from: from.toArray(), eye: cam.position.toArray(), back: back.toArray() }) }; this.#pose(); this.view.emit('swallow', e.key); return true;
  }
  /** How far from the middle of a black hole there is something to see while it swallows. */
  roomFor(e) { const { radius, half } = holeReach(e.row); return Math.min(NEAR, radius ?? Math.hypot(...half)); }
  get swallowing() { return this.show?.key || null; }
  stop() { this.job = null; const s = this.show; if (!s) return; this.show = null; this.view.scene.remove(s.group); s.assets.forEach((a) => a.dispose()); this.view.dirty = true; this.view.emit('swallow', null); }
  #pose() { const { run, group, assets } = this.show; group.position.set(...run.at); group.scale.setScalar(run.scale); group.visible = !run.hidden; for (const a of assets) a.update(run.frame); }
  /** dt: seconds. He is shown even while the other animations stand still. */
  play(dt) { const s = this.show; if (!s) return; s.frames += dt * 60; while (s.run.frame < Math.min(s.frames, GONE)) s.run.step(); if (s.frames >= HIDDEN + 30) this.stop(); else this.#pose(); this.view.dirty = true; }
  dispose() { this.stop(); this.quads?.dispose(); this.material?.dispose(); }
}

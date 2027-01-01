// A small 3D view of one thing: a model that can be turned, moved and zoomed, with its animations.
// Used where an object is chosen and in the Models section. It draws copies of its own, so playing an
// animation here never touches the level.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { collisionColors } from './collision-colors.js';
import { DEPTH, EDGES, OVER } from './collision-view.js';

const KCL = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const WIRE = new THREE.MeshBasicMaterial({ color: 0, wireframe: true, transparent: true, opacity: 0.35, depthWrite: false });
const FROM = new THREE.Vector3(0.55, 0.42, 1).normalize();

export class ModelView extends EventTarget {
  constructor(container) {
    super(); this.container = container;
    const R = this.renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, preserveDrawingBuffer: false });
    R.setPixelRatio(Math.min(2, window.devicePixelRatio)); R.setClearColor(0x1d1f23);
    this.canvas = R.domElement; this.canvas.tabIndex = 0; this.canvas.style.cssText = 'display:block;width:100%;height:100%;outline:none;touch-action:none'; container.appendChild(this.canvas);
    this.scene = new THREE.Scene(); this.body = new THREE.Group(); this.beside = new THREE.Group(); this.kcl = new THREE.Group(); this.coat = new THREE.Scene(); this.lines = new THREE.Group(); this.bones = new THREE.Group(); this.around = new THREE.Group(); this.scene.add(this.body, this.beside, this.around, this.kcl, this.lines, this.bones);
    this.camera = new THREE.PerspectiveCamera(32, 1, 1, 1e6); this.camera.position.copy(FROM).multiplyScalar(1000);
    const C = this.controls = new OrbitControls(this.camera, this.canvas); C.enableDamping = true; C.dampingFactor = 0.12; C.zoomSpeed = 1.4; C.autoRotateSpeed = 1.6;
    this.touched = false; const stop = () => { this.touched = true; C.autoRotate = false; }; C.addEventListener('start', stop); this.canvas.addEventListener('wheel', stop, { passive: true }); this.canvas.addEventListener('dblclick', () => this.frame(true));
    this.assets = []; this.friends = []; this.extras = []; this.playing = true; this.speed = 1; this.time = 0; this.show = 'model'; this.last = 0; this.dead = false;
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(container); this.resize();
    const loop = (now) => { if (this.dead) return; this.raf = requestAnimationFrame(loop); this.#frame(now); }; this.raf = requestAnimationFrame(loop);
  }
  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.lines.children.forEach((l) => l.material.resolution.set(w, h)); this.render();
  }
  /** Shows these models; they belong to the view from now on. copies: [x, y, z] of each one drawn (a ring of coins). */
  setAssets(assets, { copies = null, keepView = false } = {}) {
    for (const a of this.assets) if (!assets.includes(a)) a.dispose();
    this.assets = assets; this.body.clear(); this.copies = copies || [[0, 0, 0]];
    for (const a of assets) for (const p of this.copies) { const g = a.toGroup(); g.position.set(...p); this.body.add(g); }
    this.#visible(); this.#placeFriends(); this.#collision(); if (!keepView) this.frame(false); this.render();
  }
  /** Something of a known size beside the model (Mario), or an empty list. */
  setFriends(assets) { this.friends.forEach((a) => a.dispose()); this.friends = assets; this.#placeFriends(); this.frame(false); }
  #placeFriends() {
    this.beside.clear(); if (!this.friends.length) return; const own = this.#ownBox(), box = new THREE.Box3(); for (const a of this.friends) { this.beside.add(a.toGroup()); box.union(a.bounds); }
    this.beside.position.set(own.isEmpty() ? 0 : own.max.x - box.min.x + 40, own.isEmpty() ? 0 : own.min.y - box.min.y, own.isEmpty() ? 0 : (own.min.z + own.max.z) / 2);
  }
  /** Line drawings of invisible things: [[points, colour], …]. */
  setLines(list) {
    for (const l of [...this.lines.children]) { this.lines.remove(l); l.geometry.dispose(); l.material.dispose(); }
    for (const [points, color] of list) { const l = new LineSegments2(new LineSegmentsGeometry().setPositions(points), new LineMaterial({ color, linewidth: 3 })); l.userData.points = points; l.material.resolution.set(this.container.clientWidth || 1, this.container.clientHeight || 1); this.lines.add(l); }
    this.frame(false);
  }
  /** model | both | collision */
  setShow(show) { this.show = show; this.#collision(); }
  #collision() {
    for (const g of [this.kcl, this.coat]) for (const c of [...g.children]) { g.remove(c); c.geometry.dispose(); }
    this.body.visible = this.show !== 'collision'; if (this.show === 'model') return;
    for (const a of this.assets) {
      if (!a.kcl) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a.kcl.verts, 3)); g.setAttribute('color', new THREE.BufferAttribute(collisionColors(a), 3));
      // Over the model as one coat of colour, so that neither hides the other.
      if (this.show === 'both') [DEPTH, OVER, EDGES].forEach((m, i) => { const x = new THREE.Mesh(i ? g.clone() : g, m); x.renderOrder = i; this.coat.add(x); }); else this.kcl.add(new THREE.Mesh(g, KCL), new THREE.Mesh(g.clone(), WIRE));
    }
  }
  /** Lines from each joint to its parent, in the pose shown. */
  setBones(on) { this.showBones = on; if (!on && this.dot) this.dot.visible = false; this.#drawBones(); }
  /** The joint being changed: a dot on it. */
  markJoint(i) { this.joint = i; if (this.dot) this.dot.visible = false; this.#drawBones(); }
  #drawBones() {
    if (this.showBones && this.joint >= 0 && this.assets[0]) {
      this.dot ||= this.scene.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)), new THREE.PointsMaterial({ color: 0xffd23f, size: 12, sizeAttenuation: false, depthTest: false, transparent: true }))).children.at(-1);
      const p = this.assets[0].jointPosition(this.joint); this.dot.visible = !!p; if (p) this.dot.position.set(...p); this.dot.renderOrder = 5001;
    }
    const old = this.bones.children[0]; if (!this.showBones || !this.assets[0]) { if (old) { this.bones.remove(old); old.geometry.dispose(); } return; }
    const pts = this.assets[0].skeleton(); if (old && old.geometry.attributes.position.array.length === pts.length) { old.geometry.attributes.position.array.set(pts); old.geometry.attributes.position.needsUpdate = true; return; }
    if (old) { this.bones.remove(old); old.geometry.dispose(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); const l = new THREE.LineSegments(g, BONE); l.renderOrder = 5000; l.frustumCulled = false; this.bones.add(l);
  }
  #ownBox() { const box = new THREE.Box3(), v = new THREE.Vector3(); for (const a of this.assets) for (const p of this.copies || [[0, 0, 0]]) if (a.draws.length) box.union(a.bounds.clone().translate(v.set(...p))); for (const l of this.lines.children) for (let i = 0; i < l.userData.points.length; i += 3) box.expandByPoint(v.fromArray(l.userData.points, i)); return box; }
  get size() { const b = this.#ownBox(); return b.isEmpty() ? null : b.getSize(new THREE.Vector3()).toArray(); }
  /** Everything in the picture. again: from the side the person is looking from now on. */
  frame(again) {
    const box = this.#ownBox(); if (this.friends.length) for (const a of this.friends) box.union(a.bounds.clone().translate(this.beside.position)); if (box.isEmpty()) box.set(new THREE.Vector3(-100, -100, -100), new THREE.Vector3(100, 100, 100));
    const s = box.getBoundingSphere(new THREE.Sphere()), r = Math.max(1, s.radius), half = Math.tan(this.camera.fov * Math.PI / 360) * Math.min(1, this.camera.aspect), dir = again && !this.touched ? FROM : again ? this.camera.position.clone().sub(this.controls.target).normalize() : FROM;
    this.camera.near = r / 200; this.camera.far = r * 400; this.controls.target.copy(s.center); this.camera.position.copy(s.center).addScaledVector(dir, r / half * 1.02); this.controls.minDistance = r / 20; this.controls.maxDistance = r * 60; this.camera.updateProjectionMatrix(); this.controls.update(); this.render();
  }
  /** Size on the model of one point of the screen, at some distance from the camera. */
  pointSize(point) { const d = this.camera.getWorldDirection(new THREE.Vector3()).dot(new THREE.Vector3().subVectors(point, this.camera.position)); return 2 * Math.tan(this.camera.fov * Math.PI / 360) * Math.max(this.camera.near, d) / Math.max(1, this.container.clientHeight); }
  /** The ring of the brush on the surface; null takes it away. */
  setRing(point, normal = null, radius = 1) {
    if (!point) { if (this.ring) this.ring.visible = false; return; }
    if (!this.ring) { const pts = Array.from({ length: 64 }, (_, i) => new THREE.Vector3(Math.cos(i / 32 * Math.PI), Math.sin(i / 32 * Math.PI), 0)), line = (color, scale) => { const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true })); l.scale.setScalar(scale); l.renderOrder = 5002; l.frustumCulled = false; return l; }; this.ring = new THREE.Group(); this.ring.add(line(0x000000, 1.03), line(0xffffff, 1)); this.scene.add(this.ring); }
    this.ring.visible = true; this.ring.position.copy(point); this.ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal); this.ring.scale.setScalar(radius);
  }
  /** Painting: the right button turns the model, the middle one moves it, because the left one paints. */
  setPaintButtons(on) { this.controls.mouseButtons = on ? { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE } : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }; }
  turn(on) { this.controls.autoRotate = on && !this.touched; }
  setPlaying(on) { this.playing = on; this.dispatchEvent(new Event('playing')); }
  /** Shows one moment of the animations, in frames. */
  seek(time) { this.time = time; for (const a of this.assets) { a.lastTime = null; a.update(time); } this.#visible(); this.#drawBones(); this.render(); }
  /** Makes some parts blink, to show where they are. */
  blink(which) { this.blinking = { which, until: performance.now() + 900 }; }
  #visible() { const b = this.blinking, now = performance.now(); if (b && now > b.until) this.blinking = null; const off = b && now < b.until && Math.floor((b.until - now) / 150) % 2 === 1; for (const g of [...this.body.children, ...this.beside.children, ...this.around.children]) for (const m of g.children) if (m.userData.draw) m.visible = !m.userData.draw.hidden && !(off && b.which(m.userData.draw)); }
  #frame(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000 || 0); this.last = now; if (!this.container.clientWidth || document.hidden) return;
    if (this.playing) { this.time += dt * 60 * this.speed; for (const a of this.assets) if (a.animated) a.update(this.time); this.dispatchEvent(new Event('tick')); }
    for (const a of [...this.friends, ...this.extras]) if (a.animated) a.update(now * 0.06); // extras: models of what stands in "around"
    this.#visible(); if (this.showBones) this.#drawBones();
    this.controls.update(dt); this.render();
  }
  /** The whole picture a little higher or lower, as when the camera shakes: 1 is half of its height. */
  setShake(y) { this.camera.projectionMatrix.elements[9] = -y; }
  /** Another camera seen in a small picture of its own, in the corner; null takes it away. hide: what is not in it. */
  setInset(camera, hide = []) { this.inset = camera ? { camera, hide } : null; }
  #drawInset() {
    const R = this.renderer, { camera, hide } = this.inset, W = this.container.clientWidth, H = this.container.clientHeight, w = Math.round(Math.min(W * 0.46, H * 0.46 * 16 / 9)), h = Math.round(w * 9 / 16), x = W - w - 8, y = H - h - 8, was = hide.map((o) => o.visible);
    hide.forEach((o) => { o.visible = false; }); R.setScissorTest(true); R.setScissor(x - 1, y - 1, w + 2, h + 2); R.setClearColor(0x8b919c); R.clear(); R.setClearColor(0x16181c);
    R.setViewport(x, y, w, h); R.setScissor(x, y, w, h); R.render(this.scene, camera); R.setClearColor(0x1d1f23); R.setScissorTest(false); R.setViewport(0, 0, W, H); hide.forEach((o, i) => { o.visible = was[i]; });
  }
  /** after: draws something more over the picture, such as a collision. */
  render() { this.#drawAll(); if (this.inset) this.#drawInset(); }
  #drawAll() { const R = this.renderer; R.render(this.scene, this.camera); if (!this.after && !this.coat.children.length) return; R.autoClear = false; if (this.coat.children.length) { R.clearDepth(); R.render(this.coat, this.camera); } this.after?.(R, this.camera); R.autoClear = true; }
  /** Which part of the model is under the pointer. */
  pick(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((clientX - r.left) / r.width * 2 - 1, 1 - (clientY - r.top) / r.height * 2), this.camera);
    // Parts that are hidden, or seen from the side the game does not draw, let the pointer through.
    let best = null; for (const asset of this.assets) for (const hit of asset.bvh().boundsTree?.raycast(ray.ray, THREE.DoubleSide) || []) {
      if (best && hit.distance >= best.distance) continue; const tri = (Math.min(hit.face.a, hit.face.b, hit.face.c) / 3) | 0; let draw = null; for (const [from, d] of asset.pickDraw) if (from <= tri) draw = d;
      const cull = draw?.mat.cull || 0, away = hit.face.normal.dot(ray.ray.direction) > 0; if (!draw || draw.hidden || cull === 3 || (cull === 2 && away) || (cull === 1 && !away)) continue; best = { distance: hit.distance, asset, draw, hit };
    }
    return best;
  }
  /** The picture as a canvas. */
  picture() { this.render(); const c = document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height; c.getContext('2d').drawImage(this.canvas, 0, 0); return c; }
  dispose() {
    this.dead = true; cancelAnimationFrame(this.raf); this.observer.disconnect(); this.controls.dispose(); this.setLines([]); this.show = 'model'; this.#collision();
    this.ring?.children.forEach((l) => { l.geometry.dispose(); l.material.dispose(); }); [...this.assets, ...this.friends, ...this.extras].forEach((a) => a.dispose()); this.assets = []; this.friends = []; this.extras = []; this.renderer.dispose(); this.renderer.forceContextLoss(); this.canvas.remove();
  }
}
const BONE = new THREE.LineBasicMaterial({ color: 0x7fd4ff, depthTest: false, transparent: true });

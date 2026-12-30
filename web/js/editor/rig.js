// Things of a camera drawn in the 3D view and moved by hand: cubes for the camera, for the point it
// looks at and for its keyframes, the way it flies, and Mario standing where it is tried out.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0), CUBE = new THREE.BoxGeometry(1, 1, 1), V = () => new THREE.Vector3();
// A camera seen from outside: its body and the frame of its picture, looking along -Z.
const VIEW = (() => { const w = 1.9, h = 1.07, d = -2.6, c = [[-w, -h, d], [w, -h, d], [w, h, d], [-w, h, d]], p = []; c.forEach((a, i) => p.push(...a, ...c[(i + 1) % 4], 0, 0, 0, ...a)); p.push(-0.5, h, d, 0, h + 0.7, d, 0, h + 0.7, d, 0.5, h, d); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return g; })();
const solid = {}, thin = {}, faint = {};
const material = (color) => (solid[color] ??= new THREE.MeshBasicMaterial({ color })), line = (color) => (thin[color] ??= new THREE.LineBasicMaterial({ color, transparent: true })), ghost = (color) => (faint[color] ??= new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.22, depthTest: false }));

export class Rig {
  constructor(view) { this.view = view; this.back = new THREE.Group(); this.front = new THREE.Group(); view.scene.add(this.back); view.overlay.add(this.front); this.handles = []; this.active = null; this.hover = null; this.on = {}; this.drag = null; this.hidden = false; }
  get empty() { return this.hidden || !this.front.children.length; }
  /** handles: [{ id, at, color, look?, up?, size?, model?, turns?, ground?, title }], lines: [{ points, color, strong? }].
   *  on: { select(id), drag(id, at, turn), drop(id) }. The active handle keeps the arrows. */
  set({ handles = [], lines = [], on = {}, active = this.active } = {}) {
    for (const g of [this.back, this.front]) for (const c of [...g.children]) { g.remove(c); if (c.userData.own) c.geometry.dispose(); }
    for (const l of lines) {
      if (l.points.length < 2) continue; const g = new THREE.BufferGeometry().setFromPoints(l.points);
      const a = new THREE.Line(g, line(l.color)), b = new THREE.Line(g, ghost(l.color)); a.userData.own = true; a.raycast = b.raycast = () => {}; a.renderOrder = b.renderOrder = 4500; a.frustumCulled = b.frustumCulled = false; this.back.add(a, b);
    }
    this.handles = handles; this.on = on;
    for (const h of handles) {
      const o = new THREE.Group(); h.object = o; o.position.copy(h.at);
      if (h.model) { for (const m of h.model) o.add(m); o.matrixAutoUpdate = false; o.matrix.copy(h.pose); this.back.add(o); }
      const mark = new THREE.Group(); mark.position.copy(h.at); h.mark = mark; mark.add(new THREE.Mesh(CUBE, material(h.color))); if (h.look) { mark.add(new THREE.LineSegments(VIEW, line(h.color))); mark.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(h.at, h.look, h.up || UP)); }
      if (!h.quiet) this.front.add(mark);
    }
    if (this.drag) this.drag.h = handles.find((h) => h.id === this.drag.h.id) || this.drag.h; // pulled while the drawing around it changes
    this.active = handles.some((h) => h.id === active) ? active : null; this.paint(); this.view.attachGizmo(); this.view.dirty = true;
  }
  clear() { if (this.handles.length || this.back.children.length) { this.drag = null; this.active = null; this.set(); } }
  get current() { return this.handles.find((h) => h.id === this.active) || null; }
  choose(id) { this.active = id; this.paint(); this.view.attachGizmo(); this.view.dirty = true; }
  paint() { for (const h of this.handles) { const c = h.id === this.active ? 0xffb52e : h.id === this.hover ? 0xffffff : h.color; h.mark.children.forEach((m) => { m.material = m.isMesh ? material(c) : line(c); }); } }
  // Handles keep the same size on the screen, however far they are.
  fit(camera) { const p = V().setFromMatrixPosition(camera.matrixWorld), k = Math.tan(camera.fov * Math.PI / 360); for (const h of this.handles) { const d = h.mark.position.distanceTo(p); h.mark.scale.setScalar(Math.max(1, d * k * (h.size || 0.026))); h.mark.visible = d > (h.look ? 150 : 40); h.mark.updateMatrixWorld(); } }
  /** The handle under the pointer. */
  at(ev) {
    if (this.hidden) return null; const v = this.view, r = v.canvas.getBoundingClientRect(); let best = null;
    for (const h of this.handles) { if (h.quiet || !h.mark.visible) continue; const p = h.mark.position.clone().project(v.camera); if (p.z > 1 || p.z < -1) continue; const d = Math.hypot(r.left + (p.x + 1) / 2 * r.width - ev.clientX, r.top + (1 - p.y) / 2 * r.height - ev.clientY); if (d < 14 && (!best || d < best.d || (Math.abs(d - best.d) < 4 && h.id === this.active))) best = { h, d }; }
    return best?.h || null;
  }
  point(h) { h = h?.id ?? null; if (h !== this.hover) { this.hover = h; this.paint(); this.view.canvas.style.cursor = h ? 'grab' : ''; this.view.dirty = true; } }
  // Pulled with the mouse alone: along the ground, or in the plane of the screen.
  begin(h, ev) { this.choose(h.id); this.on.select?.(h.id); const v = this.view, n = V().set(0, 0, 1).applyQuaternion(v.camera.quaternion); this.drag = { h, x: ev.clientX, y: ev.clientY, moved: false, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, h.mark.position) }; }
  pull(ev) {
    const d = this.drag; if (!d) return; if (!d.moved && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 4) return; d.moved = true; let at = null, up = null;
    if (d.h.ground) { const hit = this.view.pick(ev, { solid: true }); if (!hit) return; at = hit.point; up = hit.normal; } else at = this.view.ray(ev).intersectPlane(d.plane, V());
    if (at) { d.h.mark.position.copy(at); this.on.drag?.(d.h.id, at.clone(), null, up); this.view.moveGizmo(at); this.view.dirty = true; }
  }
  release() { const d = this.drag; this.drag = null; if (d?.moved) this.on.drop?.(d.h.id); }
  // Pulled by its arrows.
  take() { const h = this.current; this.drag = h ? { h, moved: true, turn: this.view.pivot.quaternion.clone() } : null; }
  moved(position, quaternion) { const d = this.drag; if (!d) return; d.h.mark.position.copy(position); this.on.drag?.(d.h.id, position.clone(), quaternion.clone().multiply(d.turn.clone().invert()), null); }
}

// Camera of the 3D view. Right button: look around; W A S D to fly and Q/E for down/up once the view
// was clicked; middle button: slide; Alt + left button: go round; wheel: nearer or farther.
// Free look and orbit can pitch smoothly past straight up/down (360°) without pole lock or sideways roll.
import * as THREE from 'three';

const native = (action, arg) => { try { Promise.resolve(window.__winctl(action, arg)).catch(() => {}); } catch { /* the window is closing */ } };
const BUTTON = { look: 2, pan: 4, orbit: 1 }; // bits of PointerEvent.buttons
const KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const finiteVec = (v) => !!v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z) && v.lengthSq() > 1e-8;

export class FlyCamera {
  constructor(camera, el, changed) {
    this.camera = camera; this.el = el; this.changed = changed; this.enabled = true; this.up = WORLD_UP.clone(); this.target = new THREE.Vector3(); this.distance = 3000;
    this.simple = false; /* only looking: the left button goes round too */ this.follow = 0; this.room = Infinity; this.speed = 1; this.sensitivity = 1; this.keys = new Set(); this.hideCursor = false; this.velocity = new THREE.Vector3(); this.drag = null; this.anim = null;
    camera.position.set(0, 1500, 4000); camera.lookAt(0, 0, 0);
    this.stop = new AbortController(); const o = { signal: this.stop.signal };
    el.addEventListener('pointerdown', (e) => {
      const kind = e.button === 2 ? 'look' : e.button === 1 ? 'pan' : e.button === 0 && (e.altKey || this.simple) ? 'orbit' : null; if (!kind || !this.enabled) return;
      if (this.drag) this.#drop();
      e.preventDefault(); el.focus?.({ preventScroll: true });
      const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
      this.drag = { kind, held: BUTTON[kind], pointerId: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, yawSign: camUp.dot(this.up) < -1e-4 ? -1 : 1 };
      this.anim = null;
      try { el.setPointerCapture(e.pointerId); } catch { /* the pointer is locked */ }
    }, o);
    el.addEventListener('pointermove', (e) => {
      const d = this.drag; if (!d) return; if (!(e.buttons & d.held)) { this.#drop(); return; } // the button came up where nobody saw it
      const locked = document.pointerLockElement === el; let x = locked ? e.movementX : e.clientX - d.x, y = locked ? e.movementY : e.clientY - d.y;
      if (d.native) {
        // The unseen pointer is put back in the middle of the view, so that it never stops at the edge of the
        // screen. Ignore only the synthetic warp jump back to the centre (not normal hand motion toward it).
        const now = performance.now();
        if (d.warp) {
          const distNow = Math.hypot(e.clientX - d.cx, e.clientY - d.cy), distPrev = Math.hypot(d.x - d.cx, d.y - d.cy);
          if ((distNow <= 24 && distPrev - distNow > 15) || Math.hypot(x, y) > 300) { x = y = 0; d.warp = 0; }
          else if (now - d.warp > 250) d.warp = 0;
        }
        if (!d.warp && Math.max(Math.abs(e.clientX - d.cx), Math.abs(e.clientY - d.cy)) > d.radius) { d.warp = now; native('cursor-recenter', `${(d.cx / window.innerWidth).toFixed(5)},${(d.cy / window.innerHeight).toFixed(5)}`); }
      }
      d.x = e.clientX; d.y = e.clientY; if (locked && Math.hypot(x, y) > 300) return; // now and then a locked pointer reports a huge step no hand made
      d.moved += Math.hypot(x, y); if (this.hideCursor && d.kind === 'look' && !d.asked && d.moved > 3) this.#hold(d);
      this.#cursor(); this[d.kind](x, y); changed();
    }, o);
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => { if (this.drag && (type === 'pointercancel' || !(e.buttons & this.drag.held))) this.#drop(); }, o);
    el.addEventListener('pointercancel', () => { if (this.drag) this.#drop(); }, o);
    el.addEventListener('lostpointercapture', (e) => { if (this.drag && this.drag.pointerId === e.pointerId && document.pointerLockElement !== el && !(e.buttons & this.drag.held)) this.#drop(); }, o);
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === el && !this.drag) document.exitPointerLock(); }, o);
    el.addEventListener('wheel', (e) => {
      e.preventDefault(); if (!this.enabled) return; this.anim = null;
      if (this.drag?.kind === 'look' || this.flying) { this.speed = Math.min(20, Math.max(0.05, Math.round(this.speed * (e.deltaY < 0 ? 1.15 : 1 / 1.15) * 100) / 100)); this.onSpeed?.(this.speed); return; }
      if (this.onWheel?.(e)) return;
      if (this.follow) this.#keep(Math.min(30000, Math.max(300, this.distance * (e.deltaY < 0 ? 1 / 1.15 : 1.15)))); else this.dolly(e); changed();
    }, { passive: false, signal: this.stop.signal });
    el.addEventListener('keydown', (e) => this.press(e), o);
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.key === 'Shift') this.fast = false; if (e.key === 'Control' || e.key === 'Meta' || e.key === 'Alt') this.keys.clear(); }, o);
    // A key or a button let go in another window never says so: nothing stays held when the view loses the keyboard.
    window.addEventListener('blur', () => this.release(), o); document.addEventListener('visibilitychange', () => this.release(), o);
    el.addEventListener('blur', () => this.release(), o);
  }
  get flying() { return this.keys.size > 0; }
  /** Takes a key that flies. */
  press(e) { if (!KEYS.has(e.code) || e.ctrlKey || e.metaKey || e.altKey || !this.enabled) return false; this.keys.add(e.code); this.fast = e.shiftKey; e.preventDefault(); e.stopPropagation(); return true; }
  /** Lets go of every key and button. */
  release() { this.keys.clear(); this.fast = false; this.velocity.set(0, 0, 0); if (this.drag) this.#drop(); this.#cursor(); }
  // Looking around with the pointer unseen: the app's window moves it back by itself; a browser locks it.
  #hold(d) {
    d.asked = true; const r = this.el.getBoundingClientRect();
    if (window.__winctl) { d.cx = r.left + r.width / 2; d.cy = r.top + r.height / 2; d.radius = Math.max(20, Math.min(150, Math.min(r.width, r.height) / 2 - 20)); d.warp = 0; native('cursor-save'); d.native = true; return; }
    try { this.el.requestPointerLock?.()?.catch?.(() => {}); } catch { /* it stays where it is, only unseen */ }
  }
  #drop() {
    const d = this.drag; this.drag = null;
    if (d?.native) native('cursor-restore');
    if (d?.pointerId !== undefined) try { if (this.el.hasPointerCapture?.(d.pointerId)) this.el.releasePointerCapture(d.pointerId); } catch {}
    if (document.pointerLockElement === this.el) document.exitPointerLock();
    this.#cursor();
  }
  #cursor() { const off = this.hideCursor && (this.flying || (!!this.drag && this.drag.moved > 3)); if (off !== !!this.unseen) { this.unseen = off; this.el.style.cursor = off ? 'none' : this.cursor || ''; } }
  /** Pointer shown over the view when it is not hidden. */
  setCursor(name) { this.cursor = name; if (!this.unseen) this.el.style.cursor = name; }
  get active() { return !!this.drag; }
  dispose() { this.release(); this.stop.abort(); }
  #setUp(up) {
    if (finiteVec(up)) this.up.copy(up).normalize();
    else if (!finiteVec(this.up)) this.up.copy(WORLD_UP);
  }
  // Safe lookAt quaternion that never degenerates when looking straight along ±up.
  #lookQuat(position, target, up) {
    const dir = new THREE.Vector3().subVectors(target, position);
    if (dir.lengthSq() < 1e-8) return this.camera.quaternion.clone();
    dir.normalize();
    const useUp = finiteVec(up) ? up.clone().normalize() : this.up.clone();
    let lookUp = useUp;
    if (Math.abs(dir.dot(lookUp)) > 0.9999) {
      // Pick a clean perpendicular up vector (preserving current camera up when possible).
      const prev = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
      prev.addScaledVector(dir, -prev.dot(dir));
      if (prev.lengthSq() > 1e-4) lookUp = prev.normalize();
      else { lookUp = new THREE.Vector3(0, 0, -1); if (Math.abs(dir.dot(lookUp)) > 0.9) lookUp.set(1, 0, 0); }
    }
    const c = this.camera.clone(); c.position.copy(position); c.up.copy(lookUp); c.lookAt(target);
    return c.quaternion.clone();
  }
  #face(f) {
    const c = this.camera, dir = finiteVec(f) ? f.clone().normalize() : new THREE.Vector3(0, 0, -1);
    c.quaternion.copy(this.#lookQuat(c.position, c.position.clone().add(dir), this.up));
    c.up.copy(this.up); c.updateMatrixWorld();
  }
  // Roll-free 360° camera rotation: pitches smoothly around the camera's own right axis (even straight down
  // and underneath), and yaws around `this.up` (flipping cleanly when upside-down so right always turns right).
  #rotate(yaw, pitch, free = true) {
    this.#setUp(null);
    const c = this.camera;
    if (!free) {
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion);
      f.applyAxisAngle(this.up, yaw);
      let side = new THREE.Vector3().crossVectors(f, this.up);
      if (side.lengthSq() < 1e-8) side.set(1, 0, 0).applyQuaternion(c.quaternion);
      side.normalize();
      const angle = f.angleTo(this.up), next = Math.min(Math.PI - 0.05, Math.max(0.05, angle - pitch));
      f.applyAxisAngle(side, angle - next).normalize();
      this.#face(f);
      return;
    }
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(c.quaternion).normalize();
    if (pitch) c.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(right, pitch));
    const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion), dot = camUp.dot(this.up);
    let sign = this.drag ? this.drag.yawSign : (dot < -1e-4 ? -1 : 1);
    // When pitching clearly past straight down/up during a continuous free-look drag, update yaw direction so left/right stays natural.
    if (this.drag && this.drag.kind === 'look' && (dot * sign < -0.5 || (Math.abs(pitch) > Math.abs(yaw) && dot * sign < -0.15))) {
      sign = this.drag.yawSign = -sign;
    }
    if (yaw) c.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(this.up, yaw * sign));
    c.quaternion.normalize();
    c.updateMatrixWorld();
  }
  // Behind somebody who flies: turning goes round them, and the way ahead passes over their head, not through it.
  #keep(distance = this.distance) { this.distance = distance; this.camera.position.copy(this.target).addScaledVector(this.behind(), Math.min(distance, this.room)); this.camera.updateMatrixWorld(); }
  /** From the point followed towards the camera, for a distance of 1. */
  behind() { const q = this.camera.quaternion; return new THREE.Vector3(0, 0, 1).applyQuaternion(q).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(q), this.follow); }
  /** Comes closer than it would like to be, where something is in the way. */
  setRoom(room) { if (Math.abs(room - this.room) < 1 || room === this.room) return; this.room = room; if (this.follow) this.#keep(); }
  /** Stays behind a point that the keys move. rise: how far above it, in parts of the distance; 0: the free camera again. */
  setFollow(rise, target = this.target, ahead = null, distance = this.distance, up = this.up) { this.follow = rise; if (!rise) { this.room = Infinity; return; } this.anim = null; this.velocity.set(0, 0, 0); this.#setUp(up); this.target.copy(target); if (ahead) this.#face(ahead); this.#keep(distance); this.changed(); }
  look(x, y) {
    if (this.follow) { const k = 0.0045 * this.sensitivity; this.#rotate(-x * k, -y * k, false); this.#keep(); return; }
    const k = 0.0035 * this.sensitivity; this.#rotate(-x * k, -y * k, true);
    this.target.copy(this.camera.position).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion), this.distance);
  }
  orbit(x, y) {
    if (this.follow) { this.look(x, y); return; }
    this.#rotate(-x * 0.006, -y * 0.006, true);
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.camera.position.copy(this.target).addScaledVector(f, -this.distance);
    this.camera.updateMatrixWorld();
  }
  pan(x, y) { const k = 2 * this.distance * Math.tan(this.camera.fov * Math.PI / 360) / Math.max(1, this.el.clientHeight), m = new THREE.Vector3(-x * k, y * k, 0).applyQuaternion(this.camera.quaternion); this.camera.position.add(m); this.target.add(m); this.camera.updateMatrixWorld(); }
  dolly(e) {
    const r = this.el.getBoundingClientRect(), dir = new THREE.Vector3(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    const step = Math.max(60, this.distance * 0.16) * (e.deltaY < 0 ? 1 : -1); this.camera.position.addScaledVector(dir, step); this.distance = Math.min(400000, Math.max(120, this.distance - step * 0.9));
    this.target.copy(this.camera.position).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion), this.distance); this.camera.updateMatrixWorld();
  }
  focus(center, radius, up = null) {
    // Approach from the visible side of the object without tilting the camera's own horizon sideways.
    const approach = finiteVec(up) ? up.clone().normalize() : WORLD_UP;
    let f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    if (finiteVec(up)) {
      f.addScaledVector(approach, -f.dot(approach));
      if (f.lengthSq() < 1e-4) f.set(approach.y, approach.z, approach.x).cross(approach);
      f.normalize().addScaledVector(approach, -0.45).normalize();
    }
    const d = radius / Math.sin(this.camera.fov * Math.PI / 360) * 1.15;
    this.lookFrom(center.clone().addScaledVector(f, -d), center, WORLD_UP);
  }
  lookFrom(position, target, up = this.up) {
    this.#setUp(up);
    const q1 = this.#lookQuat(position, target, this.up);
    this.anim = { t: 0, p0: this.camera.position.clone(), p1: position.clone(), q0: this.camera.quaternion.clone(), q1 };
    this.target.copy(target); this.distance = Math.max(1, position.distanceTo(target)); this.changed();
  }
  /** Puts the view there at once. */
  put(position, target, up) {
    const c = this.camera; this.anim = null; this.velocity.set(0, 0, 0); this.#setUp(up);
    c.position.copy(position); c.up.copy(this.up); c.quaternion.copy(this.#lookQuat(position, target, this.up)); c.updateMatrixWorld();
    this.target.copy(target); this.distance = Math.max(1, position.distanceTo(target)); this.changed();
  }
  finish() { if (this.anim) { this.anim.t = 1; this.update(0.001); } }
  update(dt) {
    const c = this.camera; let moved = false; if (this.keys.size && !document.hasFocus()) this.release(); this.#cursor();
    if (this.anim) { const a = this.anim; a.t = Math.min(1, a.t + dt / 0.35); const k = 1 - (1 - a.t) ** 3; c.position.lerpVectors(a.p0, a.p1, k); c.quaternion.slerpQuaternions(a.q0, a.q1, k); c.updateMatrixWorld(); if (a.t >= 1) this.anim = null; moved = true; }
    const k = this.keys, want = new THREE.Vector3((k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0), 0, (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0)).applyQuaternion(c.quaternion);
    want.addScaledVector(this.up, (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0)); want.multiplyScalar(3500 * this.speed * (this.fast ? 4 : 1));
    this.velocity.lerp(want, Math.min(1, dt * 10));
    if (!want.lengthSq() && this.velocity.length() < 60 * this.speed) this.velocity.set(0, 0, 0);
    if (this.velocity.lengthSq() > 4) { this.anim = null; const m = this.velocity.clone().multiplyScalar(dt); c.position.add(m); this.target.add(m); c.updateMatrixWorld(); moved = true; } else this.velocity.set(0, 0, 0);
    return moved;
  }
}

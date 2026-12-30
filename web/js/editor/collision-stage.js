// The collision of one model in a small 3D view. It gives the collision tools what the view of the
// galaxy gives them: the rays under the pointer, the handles that move triangles, a place to draw.
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { CollisionView } from './collision-view.js';
import { same } from './library.js';

const KEY = 'model', V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const base = (p) => p.split('/').pop().replace(/\.\w+$/, '').toLowerCase();

export class CollisionStage {
  /** small: the ModelView. library: reads the files. The model itself comes with setAsset. */
  constructor(small, library) {
    this.small = small; this.library = library; this.camera = small.camera; this.canvas = small.canvas; this.renderer = small.renderer; this.root = small.body; this.fly = { up: UP.clone() }; this.front = new THREE.Scene(); this.top = new THREE.Scene(); this.instanced = new Map(); this.entries = new Map(); this.placeName = '';
    this.view = 'both'; this.mode = 'translate'; this.tool = null; this.hold = null; this.selection = new Set(); /** Size of the dots of a shape, at least. */ this.dot = 0; this.kcl = new CollisionView(this); this.kcl.only = KEY;
    this.pivot = new THREE.Object3D(); this.top.add(this.pivot); const G = this.gizmo = new TransformControls(this.camera, this.canvas); G.setSize(0.8); this.top.add(G);
    G.addEventListener('dragging-changed', (e) => this.#gizmoDrag(e.value)); G.addEventListener('objectChange', () => { if (this.hold && this.held) { this.pivot.updateMatrixWorld(); this.hold.move(this.pivot.matrixWorld.clone().multiply(this.held)); } });
    this.box = document.createElement('div'); this.box.style.cssText = 'position:absolute;display:none;border:1px solid rgba(255,255,255,.8);background:rgba(255,255,255,.12);pointer-events:none;z-index:2'; small.container.appendChild(this.box);
    small.after = (r, camera) => { this.kcl.render(camera); r.clearDepth(); r.render(this.front, camera); if (G.object) r.render(this.top, camera); }; this.#listen();
  }
  set dirty(_v) { /* the small view draws all the time */ }
  get asset() { return this.set?.asset || null; }
  /** Radius of the model, or of its collision when nothing of it is seen. */
  get size() { const s = this.small.size, g = this.asset && this.kcl.geometry(this.asset); return Math.max(10, s ? Math.hypot(...s) / 2 : 0, g ? g.boundingSphere.radius : 0); }

  /** The model whose collision is worked on. title: name of the object. */
  setAsset(asset, name) {
    const row = { name }, entry = { key: KEY, kind: 'object', row, zm: new THREE.Matrix4(), copies: null, asset }; this.entries.set(KEY, entry); this.placeName = name; this.set = asset ? { asset, sky: false, list: [], matAttr: null } : null; this.instanced.clear(); if (this.set) this.instanced.set(KEY, this.set); this.place();
  }
  /** Where the collision lies: that of a moving part follows its joint. */
  place() {
    if (!this.set) return; const { asset } = this.set, m = this.#joint(asset) || new THREE.Matrix4(); this.entries.get(KEY).copies = [m]; this.set.list = [[this.entries.get(KEY), m]]; this.kcl.layer();
  }
  #joint(asset) {
    const file = asset.kclFile, main = asset.files.filter((f) => /\.kcl$/i.test(f.path)); if (!file || main.length < 2 || !asset.model?.joints) return null; const n = base(file.path), own = asset.name.toLowerCase(); if (n === own) return null;
    const names = asset.model.joints.map((j) => j.name.toLowerCase()), part = n.startsWith(own) ? n.slice(own.length) : n.replace(/parts$/, ''), i = names.findIndex((x) => x === part || x === n); if (i <= 0) return null; const m = asset.jointMatrix?.(i); return m ? m.clone() : null;
  }
  modelName(e) { return e.row.name; }
  select() {} emit() {}
  setView(v) { this.view = v; this.kcl.look.model = v !== 'collision'; this.kcl.layer(); }
  setTool(tool) { this.tool = tool; this.kcl.outline(null); this.canvas.style.cursor = tool?.cursor || ''; this.small.setPaintButtons(tool?.type === 'paint'); this.down = null; this.box.style.display = 'none'; this.kcl.layer(); this.#attach(); }
  setHold(hold) { this.hold = hold; this.#attach(); }
  setMode(mode) { this.mode = mode; this.#attach(); }
  #attach() {
    const G = this.gizmo; if (!this.hold || this.mode === 'select') { if (G.object) G.detach(); G.axis = null; return; }
    this.pivot.position.copy(this.hold.at); this.pivot.quaternion.identity(); this.pivot.scale.setScalar(1); this.pivot.updateMatrixWorld(); G.setMode(this.mode); G.setSpace(this.mode === 'scale' ? 'local' : 'world'); G.attach(this.pivot);
  }
  #gizmoDrag(on) { this.small.controls.enabled = !on; if (!this.hold) return; if (on) this.held = this.pivot.matrixWorld.clone().invert(); else if (this.held) { this.pivot.updateMatrixWorld(); const by = this.pivot.matrixWorld.clone().multiply(this.held); this.held = null; this.hold.end(by); } }

  // ---- The pointer ------------------------------------------------------------------------------------
  ray(ev) { const r = this.canvas.getBoundingClientRect(), c = new THREE.Raycaster(); c.setFromCamera(new THREE.Vector2((ev.clientX - r.left) / r.width * 2 - 1, 1 - (ev.clientY - r.top) / r.height * 2), this.camera); return c.ray; }
  /** The model under the pointer. */
  pick(ev) { const h = this.small.pick(ev.clientX, ev.clientY); if (!h) return null; const n = h.hit.face.normal.clone(); if (n.dot(this.ray(ev).direction) > 0) n.negate(); return { point: h.hit.point.clone(), normal: n, entry: this.entries.get(KEY), draw: h.draw }; }
  /** A place in the air: level with the middle of the model. */
  spotAt(ev) { const ray = this.ray(ev), c = this.small.controls.target, p = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(UP, c), V()); return { point: p && p.distanceTo(c) < this.size * 4 ? p : ray.at(this.camera.position.distanceTo(c), V()), normal: UP.clone() }; }
  focus() { this.small.touched = true; this.small.frame(true); }
  focusBox(box) { const s = box.getBoundingSphere(new THREE.Sphere()), C = this.small.controls, dir = this.camera.position.clone().sub(C.target).normalize(); this.small.touched = true; C.target.copy(s.center); this.camera.position.copy(s.center).addScaledVector(dir, Math.max(s.radius, this.size * 0.12) * 4.5); C.update(); }
  #listen() {
    const c = this.canvas, o = { capture: true, signal: (this.stop = new AbortController()).signal }, C = this.small.controls; let right = null, last = null;
    // Shift and Ctrl choose here; the small view would move the model with them.
    c.addEventListener('pointerdown', (ev) => {
      c.focus(); if (ev.button === 2) { right = { x: ev.clientX, y: ev.clientY }; return; } if (ev.button !== 0) return;
      if (this.gizmo.object && this.gizmo.axis) { C.enabled = false; return; } if (!this.tool) { this.click = { x: ev.clientX, y: ev.clientY }; return; }
      const own = this.tool.type === 'paint' || ev.shiftKey || ev.ctrlKey || ev.metaKey || ev.altKey; if (own) { ev.stopImmediatePropagation(); c.setPointerCapture(ev.pointerId); }
      if (ev.altKey) { this.alt = { x: ev.clientX, y: ev.clientY }; return; } this.down = { tool: this.tool, x: ev.clientX, y: ev.clientY, moved: false, own }; this.tool.down?.(ev);
    }, o);
    c.addEventListener('pointermove', (ev) => {
      last = ev; const d = this.down; if (d && !(ev.buttons & 1)) { this.down = null; this.box.style.display = 'none'; }
      if (this.down) { if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 4) d.moved = true; if (d.own) ev.stopImmediatePropagation(); if (d.box) this.#rubber(d, ev); else if (d.own) d.tool.move?.(ev, d); return; }
      if (!ev.buttons) this.tool?.hover?.(this.gizmo.object && this.gizmo.axis ? null : ev);
    }, o);
    c.addEventListener('pointerup', (ev) => {
      if (ev.button === 2) { if (right && Math.hypot(ev.clientX - right.x, ev.clientY - right.y) < 5) this.tool?.menu?.(ev); right = null; return; }
      if (this.alt) { if (Math.hypot(ev.clientX - this.alt.x, ev.clientY - this.alt.y) < 5) this.tool?.alt?.(ev); this.alt = null; return; }
      const k = this.click; this.click = null; if (k && Math.hypot(ev.clientX - k.x, ev.clientY - k.y) < 5) this.onClick?.(ev);
      if (!this.gizmo.dragging) C.enabled = true; const d = this.down; this.down = null; this.box.style.display = 'none'; if (d) d.tool.up?.(ev, d);
    }, o);
    c.addEventListener('pointercancel', () => { this.down = null; this.alt = null; this.box.style.display = 'none'; C.enabled = true; }, o);
    c.addEventListener('pointerleave', () => { if (!this.down) this.tool?.hover?.(null); }, o); c.addEventListener('contextmenu', (ev) => ev.preventDefault(), o);
    c.addEventListener('dblclick', (ev) => { if (this.tool) ev.stopImmediatePropagation(); }, o); c.addEventListener('wheel', () => { if (last && this.tool && !this.down) requestAnimationFrame(() => this.tool?.hover?.(last)); }, { passive: true, signal: o.signal });
  }
  #rubber(d, ev) { const r = this.small.container.getBoundingClientRect(), s = this.box.style; s.display = 'block'; s.left = `${Math.min(d.x, ev.clientX) - r.left}px`; s.top = `${Math.min(d.y, ev.clientY) - r.top}px`; s.width = `${Math.abs(ev.clientX - d.x)}px`; s.height = `${Math.abs(ev.clientY - d.y)}px`; }

  /** Takes in what changed in the open archive. False when there is another model now and it has to be read again. */
  update(doc) {
    const a = this.asset; if (!a || !doc) return true; doc.flush?.(); const now = doc.files, at = (p) => now.find((f) => f.path === p), kcl = a.kclFile ? at(a.kclFile.path) || null : now.find((f) => /\.kcl$/i.test(f.path) && base(f.path) === a.name.toLowerCase()) || now.find((f) => /\.kcl$/i.test(f.path)) || null;
    const model = (list) => list.filter((f) => /\.b[dm][ld]$/i.test(f.path)), was = model(a.files), is = model(now); if (!a.glass && (was.length !== is.length || was.some((f, i) => f.path !== is[i].path || f.data !== is[i].data))) return false;
    const old = a.kcl; a.files = [...a.files.filter((f) => !/\.(kcl|pa)$/i.test(f.path)), ...now.filter((f) => /\.(kcl|pa)$/i.test(f.path))]; a.pa = null; a.kclFile = kcl; a.hasCollision = !!kcl; a.kcl = null;
    if (kcl && old) { const k = this.library.collision(a); if (same(k.verts, old.verts)) k.verts = old.verts; else if (a.glass) return false; } // painting keeps the shape, and with it the search tree
    this.place(); return true;
  }
  /** Another of the collisions in the archive. */
  setFile(path) { const a = this.asset; a.kclFile = a.files.find((f) => f.path === path) || a.kclFile; a.kcl = null; a.pa = null; this.place(); }
  dispose() { this.stop.abort(); this.kcl.outline(null); this.kcl.choose([]); this.kcl.draft([]); this.gizmo.detach(); this.gizmo.dispose(); this.box.remove(); if (this.small.after) this.small.after = null; this.asset?.kclDraw?.geometry.dispose(); }
}

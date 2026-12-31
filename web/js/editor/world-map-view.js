// The 3D view of a world map, drawn with the game's own miniatures: points, ways, galaxies and what
// stands on the points. Points are dragged on the map's plane; names float over their galaxies. The keys that fly
// in the 3D view of a galaxy slide this one over the map: W A S D or the arrows, Q and E nearer and farther.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { PARTS, modelOfPart } from '../core/world-map.js';

const SHADOW = -700, GAME = new THREE.Vector3(0, 34000, 27000), ABOVE = new THREE.Vector3(0, 45000, 1), COLORS = { chosen: 0x38a8ff, hover: 0xffffff, hidden: 0x9aa4b2, pipe: 0x46d07a, luma: 0xff8ac8 };
const KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0], KeyQ: [0, 0, -1], KeyE: [0, 0, 1] };
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), place = (p, y = 0) => v3(p.PointPosX, p.PointPosY + y, p.PointPosZ);

export class WorldMapView extends EventTarget {
  constructor(container) {
    super(); this.container = container; this.map = null; this.library = null; this.assets = new Map(); this.chosen = []; this.hover = null; this.tool = 'select'; this.from = null; this.snap = 0; this.showSky = true; this.showNumbers = false; this.playing = true; this.paused = false; this.time = 0; this.last = 0; this.titleOf = (n) => n;
    const R = this.renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true }); R.setPixelRatio(Math.min(2, window.devicePixelRatio)); R.setClearColor(0x14161a); R.autoClear = false;
    const c = this.canvas = R.domElement; c.tabIndex = 0; c.style.cssText = 'display:block;width:100%;height:100%;outline:none;touch-action:none'; container.appendChild(c);
    this.labels = document.createElement('div'); this.labels.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none'; container.appendChild(this.labels); this.tags = [];
    this.scene = new THREE.Scene(); this.skyScene = new THREE.Scene(); this.things = new THREE.Group(); this.marks = new THREE.Group(); this.scene.add(this.things, this.marks);
    this.camera = new THREE.PerspectiveCamera(26, 1, 100, 2e6); this.camera.position.copy(GAME);
    const C = this.controls = new OrbitControls(this.camera, c); C.enableDamping = true; C.dampingFactor = 0.15; C.zoomSpeed = 1.4; C.screenSpacePanning = false; C.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }; C.maxPolarAngle = Math.PI * 0.49; C.minDistance = 4000; C.maxDistance = 400000; C.addEventListener('change', () => { this.dirty = true; });
    c.addEventListener('pointerdown', (e) => this.#down(e)); c.addEventListener('pointermove', (e) => this.#move(e)); c.addEventListener('pointerup', (e) => this.#up(e)); c.addEventListener('pointercancel', () => this.#drop()); c.addEventListener('pointerleave', () => { if (!this.held) this.#hovered(null); }); c.addEventListener('dblclick', (e) => { const hit = this.pick(e); if (hit) this.emit('open', hit); }); c.addEventListener('contextmenu', (e) => { e.preventDefault(); if (this.turned) return; const hit = this.pick(e); this.emit('menu', { hit, at: this.ground(e), x: e.clientX, y: e.clientY }); });
    this.keys = new Set(); this.fast = false; this.speed = [0, 0, 0]; this.stop = new AbortController(); const o = { signal: this.stop.signal }; window.addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.key === 'Shift') this.fast = false; if (['Control', 'Meta', 'Alt'].includes(e.key)) this.release(); }, o); window.addEventListener('blur', () => this.release(), o); document.addEventListener('visibilitychange', () => this.release(), o);
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(container); this.resize();
    const loop = (now) => { if (this.dead) return; this.raf = requestAnimationFrame(loop); this.#frame(now); }; this.raf = requestAnimationFrame(loop);
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  resize() { const w = this.container.clientWidth, h = this.container.clientHeight; if (!w || !h) return; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.size = [w, h]; this.marks.traverse((o) => o.material?.resolution?.set(w, h)); this.dirty = true; }

  // ---- What is shown
  /** One model for each name (and colour), shared by everything that looks the same. */
  #asset(name, look = '') {
    const key = `${name}|${look}`, there = this.assets.get(key); if (there) return there; const slot = { key, name, look, asset: null, turn: 0 }; this.assets.set(key, slot); this.#read(slot); return slot;
  }
  #archive(name) { return this.library.game.docs.get(`objectdata/${name}.arc`.toLowerCase()); }
  #read(slot) {
    const { key, name, look } = slot, turn = ++slot.turn; slot.doc = this.#archive(name); slot.revision = slot.doc?.revision ?? 0;
    void this.library.copy(name).then((a) => {
      if (this.dead || this.assets.get(key) !== slot || slot.turn !== turn) { a?.dispose(); return; } slot.asset?.dispose(); slot.asset = a; if (/^WorldMap/.test(name)) this.skyScene.clear(); if (!a) { this.sync(); return; } const file = (re) => a.files.find((f) => re.test(f.path)) || null;
      if (/^MiniRoute(Point|Line)$/.test(name)) { a.play('brk', file(look === 'pink' ? /TicoBuild\.brk$/i : /Normal\.brk$/i)); a.update(0); } else if (name === 'MiniWorldWarpPoint') { a.play('bck', file(look === 'back' ? /Previous\.bck$/i : /Next\.bck$/i)); a.play('btk', file(look === 'back' ? /Previous\.btk$/i : /Next\.btk$/i)); } else if (name === 'MiniStarCheckPoint') a.play('bck', file(/Standby\.bck$/i));
      this.sync();
    });
  }
  /** Reads again the models changed in another tool; each stays as it was until the new one is there. all: every model. */
  renew(all = false) { for (const s of this.assets.values()) { const doc = this.#archive(s.name); if (all || (doc && (doc !== s.doc || (doc.revision ?? 0) !== s.revision))) this.#read(s); } }
  #put(name, look, position, scale = 1, parent = this.things) { const { asset } = this.#asset(name, look); if (!asset) return null; const g = asset.toGroup(); g.position.copy(position); if (typeof scale === 'number') g.scale.setScalar(scale); else g.scale.copy(scale); g.userData.asset = asset; parent.add(g); return g; }
  /** The map to show. The view keeps its place when the same map is given again. */
  setMap(map, library) {
    const other = this.map?.no !== map?.no || this.library !== library; if (this.library !== library) { for (const s of this.assets.values()) s.asset?.dispose(); this.assets.clear(); } this.map = map; this.library = library;
    if (other) { this.chosen = []; this.hover = null; this.from = null; this.skyScene.clear(); } this.sync(); if (other) this.frame();
  }
  /** Draws the tables again. Called after every change, undo and choice. */
  sync() {
    this.dirty = true; this.things.clear(); for (const m of [...this.marks.children]) { this.marks.remove(m); m.geometry?.dispose(); m.material?.dispose(); } this.labels.replaceChildren(); this.tags = []; const map = this.map; if (!map) return;
    const pointColor = map.colorField(map.pointTable), linkColor = map.colorField(map.linkTable), lines = [], add = (list, color, width, dashed, y = 0) => lines.push({ list, color, width, dashed, y });
    for (const p of map.points) { const at = place(p), look = p[pointColor] === 'o' ? 'pink' : ''; this.#put('MiniRoutePoint', look, at, p.SubPoint === 'o' ? v3(0.4, 1, 0.4) : 1); if (this.showSky) this.#put('MiniRoutePointShadow', '', place(p, SHADOW), p.SubPoint === 'o' ? v3(0.4, 1, 0.4) : 1); if (p.Valid !== 'o') this.#tag(place(p, 300), 'not shown', 'hidden'); }
    for (const l of map.links) {
      const a = map.point(l.PointIndexA), b = map.point(l.PointIndexB); if (!a || !b) continue; const from = place(a), to = place(b), d = to.clone().sub(from), length = Math.max(1, d.length()), turn = Math.atan2(-d.z, d.x);
      for (const [name, y] of this.showSky ? [['MiniRouteLine', 0], ['MiniRouteLineShadow', SHADOW]] : [['MiniRouteLine', 0]]) { const g = this.#put(name, name === 'MiniRouteLine' && l[linkColor] === 'o' ? 'pink' : '', from.clone().setY(from.y + y), v3(length / 1000, 1, 1)); if (g) g.rotation.y = turn; }
      if (l.IsSubRoute === 'o') add([from, to], COLORS.hidden, 2, true, 330);
      if (l.CloseStageName || l.CloseGameFlag || (l.CloseStageScenarioNo ?? -1) > 0) this.#tag(from.clone().add(to).multiplyScalar(0.5).setY(from.y + 400), l.CloseStageName ? `after ${this.titleOf(l.CloseStageName)}` : 'opens later', 'lock');
    }
    for (const g of map.galaxies) { const p = map.point(g.PointPosIndex); if (!p) continue; const at = place(p).add(v3(g.PosOffsetX, g.PosOffsetY, g.PosOffsetZ)), on = this.chosen.some((c) => c.row === g) || this.hover?.row === g; this.#put(g.MiniatureName, '', at, (on ? g.ScaleMax : g.ScaleMin) || 1); this.#tag(at.clone().add(v3(g.NamePlatePosX, g.NamePlatePosY + 900, g.NamePlatePosZ)), this.titleOf(g.StageName), 'galaxy'); }
    for (const r of map.parts) {
      const p = map.point(r.PointIndex); if (!p) continue; const type = r.PartsTypeName, name = modelOfPart(r), at = place(p).add(v3(...(PARTS[type]?.[3] || [0, 0, 0]))), look = type === 'WorldWarpPoint' && r.Param00 < map.no ? 'back' : ''; if (name) this.#put(name, look, at);
      const text = { StarCheckPoint: `${r.Param00} ★`, TicoRouteCreator: `${r.Param00} Star Bits`, WorldWarpPoint: this.worldTitle?.(r.Param00) || `World ${r.Param00}`, StarRoadWarpPoint: this.worldTitle?.(r.Param00) || `World ${r.Param00}` }[type]; if (text) this.#tag(at.clone().add(v3(0, type === 'StarRoadWarpPoint' ? 3500 : 2600, 0)), text, 'part');
      const end = type === 'EarthenPipe' ? map.point(r.Param00) : type === 'TicoRouteCreator' ? map.point(r.Param01) : null; if (end && !(type === 'EarthenPipe' && r.Param00 < r.PointIndex && map.partsAt(r.Param00).some((q) => q.PartsTypeName === type && q.Param00 === r.PointIndex))) add(arc(place(p, 500), place(end, 500)), type === 'EarthenPipe' ? COLORS.pipe : COLORS.luma, 2, true);
    }
    if (this.showNumbers) for (const p of map.points) this.#tag(place(p, 260), String(p.Index), 'number');
    // What is chosen, and what is under the pointer.
    for (const [list, color] of [[this.hover ? [this.hover] : [], COLORS.hover], [this.chosen, COLORS.chosen]]) for (const { kind, row } of list) {
      if (kind === 'link') { const a = map.point(row.PointIndexA), b = map.point(row.PointIndexB); if (a && b) add([place(a), place(b)], color, 5, false, 350); continue; }
      const p = kind === 'point' ? row : map.point(kind === 'galaxy' ? row.PointPosIndex : row.PointIndex); if (p) add(Array.from({ length: 49 }, (_, i) => place(p, 320).add(v3(Math.cos(i / 24 * Math.PI) * 1750, 0, Math.sin(i / 24 * Math.PI) * 1750))), color, 4, false);
    }
    if (this.tool === 'connect' && this.from && this.pointer) add([place(this.from), this.pointer], COLORS.chosen, 3, true, 350);
    for (const { list, color, width, dashed, y } of lines) {
      const flat = []; for (let i = 0; i + 1 < list.length; i++) flat.push(list[i].x, list[i].y + y, list[i].z, list[i + 1].x, list[i + 1].y + y, list[i + 1].z);
      const l = new LineSegments2(new LineSegmentsGeometry().setPositions(flat), new LineMaterial({ color, linewidth: width, dashed, dashSize: 500, gapSize: 350, transparent: true, depthTest: false })); if (dashed) l.computeLineDistances(); l.material.resolution.set(...(this.size || [1, 1])); l.renderOrder = 9000; l.frustumCulled = false; this.marks.add(l);
    }
    if (this.showSky && !this.skyScene.children.length && this.library) for (const n of ['Sky', 'Model']) { const name = `WorldMap${String(map.no).padStart(2, '0')}${n}`; if (map.no <= 7) this.#put(name, '', v3(), 1, this.skyScene); }
  }
  #tag(at, text, kind) { const el = document.createElement('span'); el.textContent = text; el.dataset.tag = kind; el.className = 'world-map-tag'; this.labels.appendChild(el); this.tags.push({ el, at }); }

  // ---- Camera
  frame() { const b = new THREE.Box3(); for (const p of this.map?.points || []) b.expandByPoint(place(p)); if (b.isEmpty()) b.set(v3(-10000, 0, -10000), v3(10000, 0, 10000)); const c = b.getCenter(v3()), s = b.getSize(v3()), half = Math.tan(this.camera.fov * Math.PI / 360), far = Math.max((s.x / 2 + 10000) / (half * this.camera.aspect), (s.z / 2 + 7000) / half); this.controls.target.copy(c); this.camera.position.copy(c).addScaledVector((this.above ? ABOVE : GAME).clone().normalize(), far); this.controls.update(); this.dirty = true; }
  setAbove(on) { this.above = on; const d = this.camera.position.distanceTo(this.controls.target); this.camera.position.copy(this.controls.target).addScaledVector((on ? ABOVE : GAME).clone().normalize(), d); this.controls.update(); this.dirty = true; }
  lookAt(p) { const d = place(p).sub(this.controls.target); this.controls.target.add(d); this.camera.position.add(d); this.dirty = true; }

  /** Takes a key that moves the view. */
  press(e) { if (e.key === 'Shift') this.fast = true; if (!KEYS[e.code] || e.ctrlKey || e.metaKey || e.altKey) return false; this.keys.add(e.code); this.fast = e.shiftKey; return true; }
  release() { this.keys.clear(); this.fast = false; }
  // As fast as what is shown is wide, so that it feels the same from near and from far.
  #slide(dt) {
    const want = [0, 0, 0], s = this.speed, C = this.controls; for (const k of this.keys) KEYS[k].forEach((v, i) => { want[i] += v; }); for (let i = 0; i < 3; i++) { s[i] += (Math.sign(want[i]) * (this.fast ? 3 : 1) - s[i]) * Math.min(1, dt * 12); if (!want[i] && Math.abs(s[i]) < 0.01) s[i] = 0; } if (!s.some(Boolean)) return;
    const from = v3().subVectors(this.camera.position, C.target), d = from.length(), ahead = v3(-from.x, 0, -from.z); if (ahead.length() < d * 1e-7) ahead.set(0, 0, -1); ahead.normalize();
    const by = ahead.clone().multiplyScalar(s[1]).add(v3(-ahead.z, 0, ahead.x).multiplyScalar(s[0])).multiplyScalar(d * 0.4 * dt), far = Math.min(C.maxDistance, Math.max(C.minDistance, d * Math.exp(s[2] * dt)));
    C.target.add(by); this.camera.position.copy(C.target).add(from.multiplyScalar(far / d)); this.dirty = true;
  }

  // ---- Pointer
  #ray(e) { const r = this.canvas.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.camera); return ray.ray; }
  /** Where the pointer is on the map's plane. */
  ground(e, y = 0) { return this.#ray(e).intersectPlane(new THREE.Plane(v3(0, 1, 0), -y), v3()); }
  #screen(p) { const q = p.clone().project(this.camera); return q.z > 1 ? null : [(q.x + 1) / 2 * this.size[0], (1 - q.y) / 2 * this.size[1]]; }
  /** What is under the pointer: { kind: point | galaxy | part | link, row }. */
  pick(e, points = false) {
    const map = this.map; if (!map) return null; const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = null; const near = (at, size, hit) => { const s = this.#screen(at), q = s && this.#screen(at.clone().add(v3(size, 0, 0).applyQuaternion(this.camera.quaternion))); if (!s) return; const reach = Math.max(9, Math.hypot(q[0] - s[0], q[1] - s[1])), d = Math.hypot(s[0] - x, s[1] - y) / reach; if (d <= 1 && (!best || d < best.d)) best = { d, hit }; };
    for (const p of map.points) near(place(p), 1500, { kind: 'point', row: p }); if (points) return best?.hit || null;
    for (const g of map.galaxies) { const p = map.point(g.PointPosIndex); if (p) near(place(p).add(v3(g.PosOffsetX, g.PosOffsetY, g.PosOffsetZ)), 2300, { kind: 'galaxy', row: g }); }
    for (const q of map.parts) { const p = map.point(q.PointIndex); if (p) near(place(p, 1300), 1500, { kind: 'part', row: q }); }
    if (best) return best.hit;
    for (const l of map.links) { const a = map.point(l.PointIndexA), b = map.point(l.PointIndexB), s = a && this.#screen(place(a)), t = b && this.#screen(place(b)); if (!s || !t) continue; const dx = t[0] - s[0], dy = t[1] - s[1], k = Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(s[0] + dx * k - x, s[1] + dy * k - y); if (d < 9 && (!best || d < best.d)) best = { d, hit: { kind: 'link', row: l } }; }
    return best?.hit || null;
  }
  pointOf(hit) { return !hit || hit.kind === 'link' ? null : hit.kind === 'point' ? hit.row : this.map.point(hit.kind === 'galaxy' ? hit.row.PointPosIndex : hit.row.PointIndex); }
  #round(v) { return this.snap ? Math.round(v / this.snap) * this.snap : Math.round(v); }
  #hovered(hit) { if (hit?.row === this.hover?.row) return; this.hover = hit; this.canvas.style.cursor = this.tool !== 'select' ? 'crosshair' : hit ? 'pointer' : ''; this.sync(); this.emit('hover', hit); }
  #down(e) {
    this.canvas.focus(); this.turned = false; this.start = [e.clientX, e.clientY]; if (e.button) return; const hit = this.pick(e, this.tool === 'connect'), p = this.pointOf(hit); this.pressed = hit;
    if (this.tool === 'connect') { this.controls.enabled = false; if (p) { if (!this.from) { this.from = p; this.sync(); } else { if (p !== this.from) this.emit('connect', { a: this.from, b: p }); this.from = p; this.sync(); } } return; }
    if (this.tool === 'add') { this.controls.enabled = !!hit; if (!hit) { const at = this.ground(e); if (at) this.emit('add', { x: this.#round(at.x), z: this.#round(at.z) }); } return; }
    if (!p) return; this.controls.enabled = false; this.canvas.setPointerCapture(e.pointerId); const mine = this.chosen.some((c) => c.row === hit.row), list = mine ? [...new Set(this.chosen.map((c) => this.pointOf(c)).filter(Boolean))] : [p];
    this.held = { from: this.ground(e, p.PointPosY), lead: p, list: list.map((q) => [q, q.PointPosX, q.PointPosZ]), moved: false, id: `drag${performance.now()}` };
  }
  #move(e) {
    const far = this.start && Math.hypot(e.clientX - this.start[0], e.clientY - this.start[1]) > 4; if (far && e.buttons) this.turned = true; const h = this.held;
    if (h) {
      if (!h.moved && !far) return; if (!h.moved && !this.chosen.some((c) => c.row === this.pressed.row)) this.emit('select', { hit: this.pressed, add: false }); h.moved = true; const at = this.ground(e, h.lead.PointPosY); if (!at || !h.from) return; const lead = h.list.find(([q]) => q === h.lead), dx = this.#round(lead[1] + at.x - h.from.x) - lead[1], dz = this.#round(lead[2] + at.z - h.from.z) - lead[2];
      this.emit('move', { list: h.list.map(([q, x, z]) => [q, x + dx, z + dz]), id: h.id }); return;
    }
    if (e.buttons) return; if (this.tool === 'connect') { this.pointer = this.ground(e); if (this.from) this.sync(); } this.#hovered(this.pick(e, this.tool === 'connect'));
  }
  #up(e) { const h = this.held, click = this.start && Math.hypot(e.clientX - this.start[0], e.clientY - this.start[1]) <= 4; this.#drop(); if (e.button || this.tool === 'connect' || !click || h?.moved) return; if (this.tool === 'add' && !this.pressed) return; this.emit('select', { hit: this.pressed || null, add: e.shiftKey || e.ctrlKey }); }
  #drop() { this.held = null; this.controls.enabled = true; }
  setTool(tool) { this.tool = tool; this.from = null; this.pointer = null; this.canvas.style.cursor = tool === 'select' ? '' : 'crosshair'; this.sync(); }
  select(list) { this.chosen = list; this.sync(); }

  // ---- Drawing
  #frame(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000 || 0); this.last = now; if (this.paused || !this.container.clientWidth || document.hidden) return; this.#slide(dt); this.controls.update();
    if (this.playing) { this.time += dt * 60; for (const { asset } of this.assets.values()) if (asset?.animated && !/^MiniRoute/.test(asset.name)) { asset.update(this.time); this.dirty = true; } } if (!this.dirty) return; this.dirty = false;
    const r = this.renderer; r.clear(); if (this.showSky && this.skyScene.children.length) { r.render(this.skyScene, this.camera); r.clearDepth(); } r.render(this.scene, this.camera);
    for (const { el, at } of this.tags) { const s = this.#screen(at); el.style.display = s ? '' : 'none'; if (s) el.style.transform = `translate(-50%, -100%) translate(${s[0].toFixed(1)}px, ${s[1].toFixed(1)}px)`; }
  }
  picture() { this.dirty = true; this.#frame(performance.now()); const c = document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height; c.getContext('2d').drawImage(this.canvas, 0, 0); return c; }
  dispose() { this.dead = true; this.stop.abort(); cancelAnimationFrame(this.raf); this.observer.disconnect(); this.controls.dispose(); this.map = null; this.sync(); for (const s of this.assets.values()) s.asset?.dispose(); this.assets.clear(); this.renderer.dispose(); this.canvas.remove(); this.labels.remove(); }
}
/** A bow from one point to another. */
function arc(a, b) { const h = a.distanceTo(b) * 0.22; return Array.from({ length: 25 }, (_, i) => a.clone().lerp(b, i / 24).setY(a.y + Math.sin(i / 24 * Math.PI) * h)); }

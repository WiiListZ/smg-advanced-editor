// The 3D view of a galaxy: every zone with its real models, areas, gravity, paths, start points and
// collision; selecting, moving, turning, scaling, placing on surfaces and painting collision.
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { acceleratedRaycast } from 'three-mesh-bvh';
import { KINDS, rowId } from '../core/stage.js';
import { isSky, GROUPS, colorFrame, modelNameOf } from '../data/object-models.js';
import { STAR_OBJECT } from '../core/star-look.js';
import { areaLines, gravityLines, holeLines, insideArea, pathCurve, volumeSpec } from './shapes.js';
import { BlackHoles } from './black-holes.js';
import { holeLook, isBlackHole } from '../core/black-hole.js';
import { FlyCamera } from './fly-camera.js';
import { Flights } from './flights.js';
import { flightOf, isLauncher, launcherPose } from '../core/flight.js';
import { endToEnd, restroke, setStrokes, stroke, strokes } from './strokes.js';
import { colorOf, pathSelectColor } from '../data/colors.js';
import { OWN } from '../data/own-objects.js';
import { CollisionView } from './collision-view.js';
import { Rig } from './rig.js';
import { animationsOf } from './cutscene-stage.js';

THREE.Mesh.prototype.raycast = acceleratedRaycast;
const DEG = Math.PI / 180, V = () => new THREE.Vector3();
export const eulerOf = (r) => new THREE.Euler((r.dir_x || 0) * DEG, (r.dir_y || 0) * DEG, (r.dir_z || 0) * DEG, 'ZYX');
export function rowMatrix(row, scaled = true) {
  return new THREE.Matrix4().compose(new THREE.Vector3(row.pos_x || 0, row.pos_y || 0, row.pos_z || 0), new THREE.Quaternion().setFromEuler(eulerOf(row)), scaled ? new THREE.Vector3(row.scale_x ?? 1, row.scale_y ?? 1, row.scale_z ?? 1) : new THREE.Vector3(1, 1, 1));
}
export function eulerDegrees(q) {
  const e = new THREE.Euler().setFromQuaternion(q, 'ZYX');
  return [e.x, e.y, e.z].map((v) => { const d = Math.round(v / DEG * 1000) / 1000; return Object.is(d, -0) ? 0 : d; });
}
const round = (v) => Math.round(v * 1000) / 1000, PICTURE = 16 / 9;
const MODELLED = new Set(['object', 'mappart', 'child', 'start']);
const LINED = new Set(['area', 'camarea', 'gravity']);
const isHole = (e) => isBlackHole(e.row.name) && e.kind !== 'path', isPlacedLauncher = (e) => isLauncher(e.row.name) && e.kind !== 'path', modelled = (e) => MODELLED.has(e.kind) || isHole(e);
const GROW = 1.4;

export class Viewport extends EventTarget {
  /** still: no input and no frame loop, only render() on request (pictures of galaxies and objects). */
  constructor(container, { still = false } = {}) {
    super();
    this.container = container; this.still = still;
    // Materials of the game leave any alpha behind: without an alpha of its own, the picture covers what is under it.
    const canvas = document.createElement('canvas'), context = canvas.getContext('webgl2', { alpha: false, antialias: true, stencil: true, powerPreference: 'high-performance', preserveDrawingBuffer: still }) || undefined;
    this.renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance', preserveDrawingBuffer: still });
    this.renderer.debug.checkShaderErrors = !still; this.renderer.setPixelRatio(still ? 1 : Math.min(2, window.devicePixelRatio)); this.renderer.setClearColor(0x15171b);
    this.renderer.autoClear = false; this.renderer.debug.checkShaderErrors = !!globalThis.checkShaders; // asking for errors would wait for every shader
    this.cold = []; this.warming = new Set();
    this.canvas = this.renderer.domElement; this.canvas.tabIndex = 0; this.canvas.style.cssText = 'display:block;width:100%;height:100%;outline:none';
    container.appendChild(this.canvas);
    this.camera = new THREE.PerspectiveCamera(50, 1, 5, 5e6);
    this.fly = new FlyCamera(this.camera, this.canvas, () => { this.dirty = true; }); this.fly.onSpeed = (v) => this.emit('fly-speed', v);
    // Drawn in this order: the sky, what the game shows, its collision, the editor's own marks and lines, the arrows.
    this.scene = new THREE.Scene(); this.skyScene = new THREE.Scene(); this.front = new THREE.Scene(); this.overlay = new THREE.Scene();
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.lineRoot = new THREE.Group(); this.areaFillRoot = new THREE.Group(); this.pathRoot = new THREE.Group(); this.markRoot = new THREE.Group(); this.signs = new THREE.Group(); this.signs.add(this.lineRoot, this.areaFillRoot, this.pathRoot, this.markRoot); this.scene.add(this.signs);
    this.ghostRoot = new THREE.Group(); this.front.add(this.ghostRoot);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.6)); const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(1, 2, 1.5); this.scene.add(sun); this.front.add(new THREE.AmbientLight(0xffffff, 1.6), sun.clone());
    this.grid = this.#makeGrid(); this.scene.add(this.grid);

    this.stage = null; this.library = null; this.entries = new Map(); this.selection = new Set(); this.hover = null;
    this.show = Object.fromEntries(Object.keys(KINDS).map((k) => [k, !['debug', 'pos', 'sound', 'change', 'camarea', 'demo'].includes(k)]));
    this.showSky = true; this.showGrid = false; this.view = 'models'; // models | both | collision
    this.scenario = 1; this.isolated = null; this.playing = true; this.time = 0; this.lighting = null; this.lightOverride = null;
    this.instanced = new Map(); this.markers = new Map(); this.pending = 0; this.dirty = true; this.looks = new Map(); this.snap = { move: 0, turn: 0 };
    this.mode = 'translate'; this.space = 'local'; this.placing = null; this.tool = null; this.hold = null; this.dragOnSurface = true; this.alignToSurface = false; this.groundSnap = false; this.pathHandles = true; this.showGizmo = true; this.highlightSelected = true; this.highlightHover = true; this.highlightLines = true; this.highlightFill = false; this.cursorPos = null; this.hoverDirty = false;
    this.pivot = new THREE.Object3D(); this.overlay.add(this.pivot);
    this.gizmo = new TransformControls(this.camera, this.canvas); this.gizmo.setSize(0.85); this.gizmo.setSpace(this.space); this.overlay.add(this.gizmo);
    this.gizmo.addEventListener('change', () => { this.dirty = true; });
    this.gizmo.addEventListener('dragging-changed', (e) => this.#gizmoDrag(e.value));
    this.gizmo.addEventListener('objectChange', () => this.#gizmoMove());
    this.kcl = new CollisionView(this); this.rig = new Rig(this); this.holes = new BlackHoles(this); this.flights = new Flights(this); this.pictureFov = null; this.clean = false;
    this.boxEl = document.createElement('div'); this.boxEl.style.cssText = 'position:absolute;border:1px solid #f0a43a;background:#f0a43a22;pointer-events:none;display:none'; container.appendChild(this.boxEl);
    this.inputStop = new AbortController();
    if (!still) this.#input();
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(container); this.resize();
    this.clock = performance.now();
    if (still) return;
    const loop = () => { if (this.disposed) return; this.raf = requestAnimationFrame(loop); this.#frame(); };
    loop();
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  on(type, fn) { const h = (e) => fn(e.detail); this.addEventListener(type, h); return () => this.removeEventListener(type, h); }
  dispose() { this.disposed = true; cancelAnimationFrame(this.raf); this.inputStop?.abort(); this.observer.disconnect(); this.gizmo.dispose(); this.fly.dispose(); this.holes.dispose(); this.flights.stop(); this.renderer.dispose(); this.canvas.remove(); this.boxEl.remove(); }
  // A new size empties the canvas: it is drawn again at once, or it would flash while a panel is dragged.
  resize() { const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight), was = this.renderer.getSize(new THREE.Vector2()); if (was.x === w && was.y === h && this.sized) return; this.sized = true; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; if (!this.still) setStrokes({ screen: [w, h] }); if (this.pictureFov) this.setPictureFov(this.pictureFov); this.camera.updateProjectionMatrix(); this.dirty = true; if (this.stage && !this.still) { this.dirty = false; this.render(); } }
  /** Shows what a camera of the game sees: its 16:9 picture fits inside the view. null: the editor's own field of view. */
  setPictureFov(fov, normal = 50) { this.pictureFov = fov; const a = this.camera.aspect, half = Math.tan((fov || normal) * Math.PI / 360); this.camera.fov = Math.atan(fov && a < PICTURE ? half * PICTURE / a : half) * 360 / Math.PI; this.camera.updateProjectionMatrix(); this.dirty = true; }
  /** Where the view is now, as a camera. */
  pose() { const c = this.camera; return { eye: c.position.clone(), target: this.fly.target.clone(), up: V().set(0, 1, 0).applyQuaternion(c.quaternion), fov: this.pictureFov || c.fov }; }
  /** Only the picture: no marks, lines or cubes. */
  setClean(on) { this.clean = on; this.rig.back.visible = !on; this.rig.hidden = on; this.setQuiet(this.quiet); }
  /** Hides areas, gravity, paths and marks, while something else is drawn over the models. */
  /** Width of the outlines of areas, gravity and paths, in pixels. */
  setLineWidth(n) { setStrokes({ width: n }); this.dirty = true; }
  /** The arrows of the gravity fields, that say where things fall. */
  setGravityArrows(on) { if ((this.arrows !== false) === on) return; this.arrows = on; this.#lines(); }
  /** Where the black holes swallow what comes in. */
  setHoleAreas(on) { if (this.holes.shown === on) return; this.holes.shown = on; this.#lines(); this.setQuiet(this.quiet); }
  /** Whether the small Bézier control-handle cubes and arms on paths are shown. */
  setPathHandles(on) {
    const v = !!on;
    if (this.pathHandles === v) return;
    this.pathHandles = v;
    if (!v) {
      let dropped = false;
      for (const k of [...this.selection]) if (this.entries.get(k)?.handle) { this.selection.delete(k); dropped = true; }
      if (this.hover && this.entries.get(this.hover)?.handle) this.hover = null;
      if (dropped) { this.#attachGizmo(); this.emit('selection', this.selected()); }
    }
    if (this.stage) { this.#paths(); this.#highlight(); }
    this.dirty = true;
  }
  /** Whether the move/rotate/scale axes gizmo is shown on selected objects. */
  setShowGizmo(on) {
    const v = !!on;
    if (this.showGizmo === v) return;
    this.showGizmo = v;
    this.#attachGizmo();
  }
  /** Whether selected objects and hovered objects are highlighted in the 3D view. Of areas and gravity: their lines, and what they enclose. */
  setHighlights(selected, hover, areaLines = true, areaFill = false) {
    const next = [!!selected, !!hover, !!areaLines, !!areaFill];
    if ([this.highlightSelected, this.highlightHover, this.highlightLines, this.highlightFill].every((x, i) => x === next[i])) return;
    [this.highlightSelected, this.highlightHover, this.highlightLines, this.highlightFill] = next;
    this.#highlight();
  }
  setQuiet(on) { this.quiet = on; for (const o of [this.markRoot, this.lineRoot, this.areaFillRoot, this.pathRoot, this.holes.areas]) o.visible = !on && !this.clean && !this.tool?.quiet && (o !== this.holes.areas || this.holes.shown); this.dirty = true; }
  #makeGrid() { const g = new THREE.GridHelper(100000, 100, 0x4a5058, 0x2b2f35); g.material.transparent = true; g.material.opacity = 0.55; g.visible = false; return g; }

  // ---- Contents ------------------------------------------------------------------------------
  setStage(stage, library) {
    this.flights.stop(); this.fly.release(); this.fly.enabled = true; this.stage = stage; this.library = library; this.selection.clear(); this.entries.clear(); this.hover = null; this.hoverDirty = false; this.placing = null; this.hold = null; this.#clearGhost();
    for (const m of this.instanced.values()) this.#dropInstanced(m);
    this.instanced.clear();
    this.sync();
  }
  #clearGroup(g) { for (const c of [...g.children]) { g.remove(c); c.geometry?.dispose?.(); if (!c.userData.sharedMaterial) c.material?.dispose?.(); } }
  #dropInstanced(set) { for (const m of set.meshes) { m.parent?.remove(m); m.dispose(); m.geometry.dispose(); } }

  #zoneVisible(inst) { return this.isolated ? inst.zone.name === this.isolated : !inst.loose; }
  /** Is a layer of this placed zone on in the chosen star? */
  #layerShown(inst, layer) {
    const no = this.scenario && this.stage.playedIn(this.scenario); if (!no || this.isolated) return !no || this.stage.layerOn(inst.zone.name, layer, no);
    return this.stage.layerOn(inst.zone.name, layer, no) && inst.layers.every(([z, l]) => this.stage.layerOn(z, l, no));
  }
  instanceMatrix(inst) {
    const m = new THREE.Matrix4();
    if (this.isolated) return m;
    for (const r of inst.chain) m.multiply(rowMatrix(r, false));
    return m;
  }
  /** Rebuilds what is shown from the tables. Fast enough to call after every edit. */
  sync() {
    if (!this.stage) return;
    this.stage.link();
    const old = this.entries, entries = new Map(), need = new Map();
    for (const zone of this.stage.zones.values()) for (const inst of zone.instances) {
      if (!this.#zoneVisible(inst)) continue;
      const zm = this.instanceMatrix(inst);
      for (const l of zone.lists) {
        const on = this.#layerShown(inst, l.layer), shown = this.show[l.kind] && on && !(this.noStarts && l.kind === 'start');
        for (const row of l.table.rows) {
          const key = `${inst.key}|${rowId(row)}`, was = old.get(key);
          const e = was || { key };
          Object.assign(e, { inst, zone, kind: l.kind, layer: l.layer, part: l.part, table: l.table, row, zm, on, visible: shown });
          e.world = zm.clone().multiply(rowMatrix(row)); e.pose = zm.clone().multiply(rowMatrix(row, false));
          entries.set(key, e);
        }
      }
    }
    this.entries = entries;
    for (const k of [...this.selection]) if (!entries.has(k) && !k.includes('#')) this.selection.delete(k);
    this.#paths();
    for (const e of entries.values()) if (modelled(e)) { const n = this.modelName(e); if (n !== e.modelName) { e.modelName = n; e.assets = null; } if (e.assets === null || e.assets === undefined) { if (!need.has(n)) need.set(n, []); need.get(n).push(e); } }
    this.#load(need);
    if (this.lighting) this.library?.lights.set(this.lighting.rows);
    this.layout(); this.#lines(); this.#attachGizmo();
    if (this.cursorPos) this.hoverDirty = true;
    this.dirty = true;
  }
  /** Frame of the colour an object stands at. A star has the colour of its row of the star table; only the engine colours Grand Stars. */
  lookOf(row) {
    const s = this.stage; if (!STAR_OBJECT.test(row.name) || !s?.scenarios?.rows.length) return colorFrame(row);
    return row.name === 'GrandStar' && !s.game.engine ? 0 : s.starColor(row.Obj_arg0 >= 0 ? row.Obj_arg0 : s.playedIn(this.scenario || 1));
  }
  modelName(e) { const own = OWN.get(e.row.name); if (own) return own.model || e.row.name; const f = e.kind === 'start' ? 0 : this.lookOf(e.row); return `${e.kind === 'start' ? 'Mario' : e.row.name}${f ? `|${f}` : ''}`; }
  async #load(need) {
    if (!need.size) return;
    const lib = this.library, stage = this.stage;
    const jobs = [...need].sort((a, b) => Number(b[1].some((e) => e.visible)) - Number(a[1].some((e) => e.visible)));
    this.pending += jobs.length; this.emit('loading', this.pending);
    let last = performance.now(), breath = last;
    const queue = jobs.slice(), work = async () => {
      while (queue.length) {
        const [name, list] = queue.shift();
        const [object, frame] = name.split('|'), assets = await lib.get(object, Number(frame) || 0).catch(() => []);
        for (const e of list) e.assets = assets;
        this.pending--;
        if (performance.now() - last > 400 && this.pending) { last = performance.now(); if (stage === this.stage) { this.layout(); this.emit('loading', this.pending); } }
        if (performance.now() - breath > 10) { await new Promise((r) => setTimeout(r)); breath = performance.now(); } // the window answers in between
      }
    };
    await Promise.all(Array.from({ length: 4 }, work));
    if (stage === this.stage) { this.layout(); this.emit('loading', this.pending); this.emit('loaded'); }
  }
  // Copies drawn for one entry: usually one, several for rings of coins and patches of flowers.
  #copies(e, row = e.row, pose = e.pose) {
    if (isHole(e)) return [pose.clone().scale(V().setScalar(holeLook(row)))]; // not its scale: that is the place where it swallows
    if (isPlacedLauncher(e)) return [this.#launcherMatrix(e, row, true)];
    const g = GROUPS[e.row.name];
    if (!g) return [e.world];
    const arg = ([i, d]) => { const v = e.row[`Obj_arg${i}`]; return v === undefined || v < 0 ? d : v; };
    if (g.rail) { const pts = this.#curveOf(e); if (!pts || pts.length < 2) return [e.world]; const n = Math.min(100, Math.max(1, arg(g.rail))), out = []; for (let i = 0; i < n; i++) { const p = pts[Math.min(pts.length - 1, Math.round(i / Math.max(1, n - 1) * (pts.length - 1)))]; const m = e.world.clone(); m.setPosition(new THREE.Vector3(...p).applyMatrix4(e.zm)); out.push(m); } return out; }
    const n = Math.min(40, arg(g.count)), r = arg(g.radius);
    return Array.from({ length: Math.max(1, n) }, (_, i) => { const a = i / n * Math.PI * 2; return e.pose.clone().multiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * r, 0, Math.sin(a) * r)).scale(new THREE.Vector3(e.row.scale_x, e.row.scale_y, e.row.scale_z)); });
  }
  /** The path something is linked to: { row, table, points }, or null. */
  pathOf(e, row = e.row) {
    const id = row.CommonPath_ID; if (id === undefined || id < 0) return null;
    for (const l of e.zone.lists) if (l.kind === 'path') { const p = l.table.rows.find((r) => r.l_id === id), points = p && e.zone.pointsOf(p); if (points) return { row: p, table: l.table, points }; } return null;
  }
  /** World matrix of a Launch Star or Sling Star as the game places it: aimed along its path when linked. */
  #launcherMatrix(e, row = e.row, scaled = true) {
    const p = this.pathOf(e, row);
    if (!p) return e.zm.clone().multiply(rowMatrix(row, scaled));
    const z3 = new THREE.Matrix3().setFromMatrix4(e.zm).transpose();
    const basis = launcherPose(
      [row.pos_x || 0, row.pos_y || 0, row.pos_z || 0],
      p.row,
      this.#pointsNow(p.points.rows),
      row.Obj_arg5 !== undefined && row.Obj_arg5 !== null && row.Obj_arg5 !== -1 ? row.Obj_arg5 : 0,
      { z: V().set(0, 0, 1).applyMatrix3(z3).toArray(), x: V().set(1, 0, 0).applyMatrix3(z3).toArray() },
    );
    if (!basis) return e.zm.clone().multiply(rowMatrix(row, scaled));
    const m = new THREE.Matrix4().makeBasis(V().set(...basis.x), V().set(...basis.y), V().set(...basis.z)).setPosition(row.pos_x || 0, row.pos_y || 0, row.pos_z || 0);
    if (scaled) m.scale(V().set(row.scale_x ?? 1, row.scale_y ?? 1, row.scale_z ?? 1));
    return e.zm.clone().multiply(m);
  }
  /** World pose of an entry as the game orients it (without scale). */
  poseOf(e) { return isPlacedLauncher(e) ? this.#launcherMatrix(e, e.temp || e.row, false) : e.pose; }
  #curveOf(e) { const p = this.pathOf(e); return p && pathCurve(p.row, this.#pointsNow(p.points.rows), 12); }
  /** How the game flies Mario from a launch star, in the space of its zone; null without a path. */
  flightOf(e) { const p = this.pathOf(e), r = e.temp || e.row; return p && flightOf([r.pos_x, r.pos_y, r.pos_z], p.row, this.#pointsNow(p.points.rows)); }
  // With two points the line of the path is not where Mario flies; when a star stands off the start of a curve, he eases onto it.
  #arc(e) { const f = this.flightOf(e); return f && (f.arc || f.offset > 25) ? endToEnd(Array.from({ length: 49 }, (_, i) => f.at(i / 48))) : null; }
  /** Places every copy of every model. */
  layout() {
    const by = new Map(), marks = new Map();
    this.skies = []; const lightOf = this.#lightFinder(), holes = [];
    for (const e of this.entries.values()) {
      e.slots = []; e.drawn = false;
      if (!e.visible) continue; if (isHole(e)) holes.push(e);
      if (modelled(e) && e.assets?.length) {
        if (isSky(e.row.name)) { this.skies.push(e); if (!this.showSky) continue; }
        e.copies = this.#copies(e); e.drawn = true;
        for (const a of e.assets) { if (!by.has(a)) by.set(a, []); for (const m of e.copies) by.get(a).push([e, m, lightOf(m)]); }
      } else if (e.kind !== 'path') { if (!marks.has(e.kind)) marks.set(e.kind, []); marks.get(e.kind).push(e); }
    }
    for (const [asset, set] of this.instanced) if (!by.has(asset)) { for (const m of set.meshes) m.count = 0; set.list = []; }
    for (const [asset, list] of by) {
      let set = this.instanced.get(asset);
      if (!set || set.capacity < list.length) { if (set) this.#dropInstanced(set); set = this.#makeInstanced(asset, Math.ceil(list.length * GROW) + 1, isSky(list[0][0].row.name)); this.instanced.set(asset, set); }
      set.list = list;
      list.forEach(([e, m, l], i) => { e.slots.push([set, i]); m.toArray(set.matrices, i * 16); set.light[i] = l; }); set.lightAttr.needsUpdate = true;
      for (const m of set.meshes) { m.count = list.length; m.instanceMatrix.needsUpdate = true; }
    }
    this.holes.set(holes); this.#warm(); this.#marks(marks); this.#highlight(); this.kcl.layer(); this.setQuiet(this.quiet);
    this.dirty = true;
  }
  #makeInstanced(asset, capacity, sky) {
    const matrices = new Float32Array(capacity * 16), sel = new Float32Array(capacity), selAttr = new THREE.InstancedBufferAttribute(sel, 1), light = new Float32Array(capacity), lightAttr = new THREE.InstancedBufferAttribute(light, 1), parent = sky ? this.skyScene : this.root;
    const matAttr = new THREE.InstancedBufferAttribute(matrices, 16); matAttr.setUsage(THREE.DynamicDrawUsage); selAttr.setUsage(THREE.DynamicDrawUsage);
    const meshes = asset.draws.map((d) => {
      const g = new THREE.BufferGeometry(); for (const k in d.geometry.attributes) g.setAttribute(k, d.geometry.attributes[k]); g.setAttribute('iSel', selAttr); g.setAttribute('iLight', lightAttr);
      const m = new THREE.InstancedMesh(g, d.material, 0); m.instanceMatrix = matAttr; m.frustumCulled = false; m.renderOrder = d.order + (d.material.transparent ? 1000 : 0); m.matrixAutoUpdate = false; m.raycast = () => {}; m.userData.draw = d; m.userData.waiting = true; m.userData.glass = asset.glass || asset.name === 'PowerStarHalo'; this.cold.push(m); // the shine of a star is only there far away from it
      if (sky) m.renderOrder = d.order; parent.add(m); return m;
    });
    return { asset, capacity, matrices, matAttr, sel, selAttr, light, lightAttr, meshes, list: [], sky };
  }
  /** A model for up to n copies that are not things of the level, and starts with none. dropSet() removes it. */
  actorSet(asset, n) { const set = this.#makeInstanced(asset, n, false); this.#warm(); return set; }
  dropSet(set) { this.#dropInstanced(set); }
  /** The light that falls on what stands there. */
  lightAt(m) { return this.#lightFinder()(m); }
  // The shaders of new models are made in the background, and each model appears when its own are ready:
  // making them while drawing would hold up the whole window.
  #warm() {
    const list = this.cold; if (!list.length) return; this.cold = [];
    const job = this.prepare(list).then(() => { for (const m of list) m.userData.waiting = false; this.warming.delete(job); this.dirty = true; if (!this.warming.size) this.emit('drawable'); }); this.warming.add(job);
  }
  /** Shaders take longest: of each one a material stays when its model is given up, and the next model alike finds the shader ready. */
  keepPrograms(assets) {
    const all = this.renderer.properties, kept = (this.kept ??= new Map());
    for (const a of assets) for (const d of a.draws) { const p = all.get(d.material).currentProgram; if (!p || kept.has(p)) continue; for (const u of Object.values(d.material.uniforms)) if (u.value?.isTexture || (Array.isArray(u.value) && u.value.some((x) => x?.isTexture))) u.value = null; kept.set(p, d.material); d.material = { dispose() {} }; }
  }
  /** Resolves when these meshes can be drawn without waiting for their shaders. */
  prepare(meshes) {
    // three's own compileAsync never ends when a material is given up meanwhile, for example by opening something else.
    let left; try { left = this.renderer.compile({ traverse: (fn) => meshes.forEach(fn), traverseVisible() {} }, this.camera, this.scene); } catch { return Promise.resolve(); } const all = this.renderer.properties, end = performance.now() + 15000;
    return new Promise((done) => { const look = () => { for (const m of [...left]) { const p = all.get(m).currentProgram; if (!p || p.isReady()) left.delete(m); } if (left.size && performance.now() < end) setTimeout(look, this.still ? 4 : 10); else done(); }; look(); });
  }
  // Things without a model: a small marker in the colour of their kind.
  #marks(marks) {
    this.markList = [];
    for (const kind of Object.keys(KINDS)) {
      const list = marks.get(kind) || [], colour = new THREE.Color(KINDS[kind].color);
      let m = this.markers.get(kind);
      if (!m || m.instanceMatrix.count < list.length) { if (m) { this.markRoot.remove(m); m.dispose(); } const g = kind === 'start' ? new THREE.ConeGeometry(40, 120, 8) : kind === 'area' || kind === 'camarea' || kind === 'zone' ? new THREE.BoxGeometry(70, 70, 70) : new THREE.OctahedronGeometry(55); m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0xffffff }), Math.ceil(list.length * GROW) + 4); m.frustumCulled = false; m.raycast = () => {}; this.markers.set(kind, m); this.markRoot.add(m); }
      m.count = list.length; m.userData = { list, colour, kind };
      list.forEach((e, i) => { const pose = this.poseOf(e), p = V().setFromMatrixPosition(pose), q = new THREE.Quaternion().setFromRotationMatrix(pose); m.setMatrixAt(i, new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1))); m.setColorAt(i, colour.set(colorOf(e.kind, e.row))); e.mark = [m, i]; this.markList.push(e); });
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
  /** The lines of these stay bright, the others fade: null for all bright. */
  mark(keys) { const next = keys?.length ? new Set(keys) : null; if (!next && !this.marked) return; this.marked = next; this.#highlight(); }
  #highlight() {
    const selOn = this.highlightSelected, hovOn = this.highlightHover, isSel = (k) => selOn && this.selection.has(k), isHov = (k) => hovOn && this.hover === k;
    for (const set of this.instanced.values()) { let changed = false; /* a black hole stays black: its outline shows it is selected */ set.list.forEach(([e], i) => { const v = isHole(e) ? 0 : isSel(e.key) ? 2 : isHov(e.key) ? 1 : 0; if (set.sel[i] !== v) { set.sel[i] = v; changed = true; } }); if (changed) set.selAttr.needsUpdate = true; }
    for (const m of this.markers.values()) { m.userData.list?.forEach((e, i) => m.setColorAt(i, isSel(e.key) ? SELECTED : isHov(e.key) ? HOVER : m.userData.colour.set(colorOf(e.kind, e.row)))); if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    for (const c of [...this.areaFillRoot.children]) { if (c.userData.entry) c.userData.entry.areaFill = null; this.areaFillRoot.remove(c); }
    for (const l of this.lineRoot.children) {
      const e = l.userData.entry, area = LINED.has(e.kind), on = isSel(e.key) && (!area || this.highlightLines), hov = !on && isHov(e.key) && (!area || this.highlightLines), inSel = isSel(e.key), full = area && this.highlightFill && (inSel || isHov(e.key));
      l.material = stroke(colorOf(e.kind, e.row), on ? 'selected' : hov ? 'hover' : this.marked?.size && !this.marked.has(e.key) ? 'faint' : '');
      l.renderOrder = on ? 5000 : isHole(e) ? 4000 : LINES;
      if (full) {
        const spec = volumeSpec(e.kind, e.temp || e.row), geom = spec && areaGeom(spec.shape);
        if (geom) {
          const fill = new THREE.Mesh(geom, inSel ? AREA_FILL_SEL : AREA_FILL_HOV);
          fill.matrixAutoUpdate = false; fill.matrix.copy(l.matrix).scale(V().fromArray(spec.scale)); fill.matrixWorld.copy(fill.matrix);
          fill.renderOrder = inSel ? 4600 : 4500; fill.frustumCulled = false; fill.raycast = () => {};
          Object.assign(fill.userData, { entry: e, sharedGeometry: true, sharedMaterial: true });
          e.areaFill = fill; this.areaFillRoot.add(fill);
        }
      }
    }
    this.holes.highlight();
    for (const p of this.pathRoot.children) {
      if (p.userData.flight) {
        const base = colorOf('path', this.pathOf(p.userData.flight)?.row), sel = isSel(p.userData.flight.key), hov = !sel && isHov(p.userData.flight.key);
        p.material = stroke(sel ? pathSelectColor(base, 0.35) : hov ? pathSelectColor(base, 0.18) : base, sel ? 'pathSelected' : hov ? 'pathHover' : 'path');
        p.renderOrder = LINES;
      } else if (p.userData.path) {
        const base = colorOf('path', p.userData.path.row), sel = selOn && (this.selection.has(p.userData.path.key) || [...this.selection].some((k) => k.startsWith(`${p.userData.path.key}#`))), hov = !sel && hovOn && (this.hover === p.userData.path.key || !!this.hover?.startsWith(`${p.userData.path.key}#`));
        p.material = stroke(sel ? pathSelectColor(base, 0.35) : hov ? pathSelectColor(base, 0.18) : base, sel ? 'pathSelected' : hov ? 'pathHover' : 'path');
        p.renderOrder = LINES;
      } else if (p.userData.point) {
        const pt = p.userData.point, base = colorOf('path', pt.path.row), sel = selOn && (this.selection.has(pt.key) || this.selection.has(pt.path.key)), hov = !sel && isHov(pt.key);
        p.material = pointMaterial(sel ? pathSelectColor(base, 0.35) : hov ? pathSelectColor(base, 0.18) : base);
      } else if (p.userData.arm) {
        const pt = p.userData.arm, base = colorOf('path', pt.path.row), sel = selOn && (this.selection.has(pt.key) || this.selection.has(pt.path.key) || this.selection.has(pt.key.replace(/\.\d$/, '.0'))), hov = !sel && isHov(pt.key);
        p.material = armMaterial(sel ? pathSelectColor(base, 0.35) : hov ? pathSelectColor(base, 0.18) : base);
      }
    }
    this.dirty = true;
  }
  #lines() {
    this.#clearLines(this.lineRoot);
    for (const e of this.entries.values()) {
      e.line = null;
      const lined = isHole(e) ? this.holes.shown : LINED.has(e.kind);
      const shown = e.visible || (e.on && LINED.has(e.kind) && this.selection.has(e.key));
      if (!shown || !lined) continue;
      const pts = this.#outline(e);
      if (!pts.length) continue;
      const l = strokes(pts, colorOf(e.kind, e.row)); l.matrixAutoUpdate = false; l.matrix.copy(e.pose); l.matrixWorld.copy(e.pose); Object.assign(l.userData, { entry: e, sharedMaterial: true }); e.line = l;
      this.lineRoot.add(l);
    }
    this.#highlight();
  }
  #outline(e, row = e.row) { return isHole(e) ? holeLines(row) : e.kind === 'gravity' ? gravityLines(row, /Wire/.test(row.name) ? this.#wire(e) : null, this.arrows !== false) : areaLines(row); }
  #wire(e) { const c = this.#curveOf(e); if (!c) return null; const inv = rowMatrix(e.row, false).invert(); return c.map((p) => new THREE.Vector3(...p).applyMatrix4(inv).toArray()); }
  #clearLines(g) { for (const c of [...g.children]) { g.remove(c); if (!c.userData.sharedGeometry) c.geometry?.dispose?.(); } }
  /** Paths that should be drawn now: all visible paths, or the paths linked to the current selection even when paths are hidden. */
  #shownPaths() {
    const out = new Set();
    if (this.show.path) {
      for (const e of this.entries.values()) if (e.kind === 'path' && e.visible) out.add(e);
      return out;
    }
    const want = new Set();
    for (const k of this.selection) {
      const e = this.entries.get(k); if (!e) continue;
      if (e.kind === 'path') { if (e.on) out.add(e); continue; }
      if (e.kind === 'point') { if (e.path?.on) out.add(e.path); continue; }
      const id = e.row?.CommonPath_ID;
      if (id !== undefined && id >= 0) want.add(`${e.inst.key}|${id}`);
    }
    if (want.size) for (const e of this.entries.values()) if (e.kind === 'path' && e.on && want.has(`${e.inst.key}|${e.row.l_id}`)) out.add(e);
    return out;
  }
  #paths() {
    const shown = this.#shownPaths();
    for (const [k, e] of this.entries) if (e.kind === 'point') this.entries.delete(k);
    this.#clearLines(this.pathRoot);
    this.points = [];
    if (this.show.path || shown.size) {
      for (const e of this.entries.values()) {
        if (!e.visible || !isPlacedLauncher(e)) continue;
        const p = this.pathOf(e); if (!p) continue;
        if (!this.show.path && !this.selection.has(e.key) && ![...shown].some((s) => s.zone === e.zone && s.row === p.row)) continue;
        const pts = this.#arc(e); if (!pts) continue;
        const l = strokes(pts, colorOf('path', p.row), 'path'); l.matrixAutoUpdate = false; l.matrix.copy(e.zm); l.matrixWorld.copy(e.zm); Object.assign(l.userData, { flight: e, entry: e, sharedMaterial: true }); l.renderOrder = LINES; this.pathRoot.add(l);
      }
    }
    for (const e of shown) {
      const table = e.zone.pointsOf(e.row); if (!table) continue;
      const base = colorOf('path', e.row);
      const l = strokes(pathLine(e.row, table.rows), base, 'path'); l.matrixAutoUpdate = false; l.matrix.copy(e.zm); l.matrixWorld.copy(e.zm); Object.assign(l.userData, { path: e, sharedMaterial: true }); l.renderOrder = LINES; this.pathRoot.add(l);
      table.rows.forEach((row, i) => {
        const at = (n) => new THREE.Vector3(row[`pnt${n}_x`], row[`pnt${n}_y`], row[`pnt${n}_z`]);
        for (const n of this.pathHandles ? [0, 1, 2] : [0]) {
          const p = at(n); if (n && p.distanceTo(at(0)) < 1) continue;
          const key = `${e.key}#${rowId(row)}.${n}`, on = this.selection.has(key) || this.selection.has(e.key);
          const pt = { key, kind: 'point', path: e, zone: e.zone, inst: e.inst, layer: 'Common', table, row, handle: n, index: i, zm: e.zm, visible: true, world: e.zm.clone().multiply(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)) }; pt.pose = pt.world; this.entries.set(key, pt); this.points.push(pt);
          const m = new THREE.Mesh(n ? HANDLE : POINT, pointMaterial(on ? pathSelectColor(base, 0.35) : base));
          m.matrixAutoUpdate = false; m.matrixWorld.copy(pt.world); m.matrix.copy(pt.world); m.raycast = () => {}; m.renderOrder = LINES + 1;
          Object.assign(m.userData, { point: pt, sharedMaterial: true, sharedGeometry: true });
          const border = new THREE.LineSegments(n ? HANDLE_EDGE : POINT_EDGE, CUBE_BORDER);
          border.matrixAutoUpdate = false; border.matrixWorld.copy(pt.world); border.raycast = () => {}; border.renderOrder = LINES + 2;
          m.add(border);
          pt.mesh = m; pt.border = border; this.pathRoot.add(m);
          if (n) {
            const hg = new THREE.BufferGeometry().setFromPoints([at(0), p]), h = new THREE.LineSegments(hg, armMaterial(on ? pathSelectColor(base, 0.35) : base));
            Object.assign(h.userData, { arm: pt, sharedMaterial: true }); h.frustumCulled = false; h.matrixAutoUpdate = false; h.matrix.copy(e.zm); h.matrixWorld.copy(e.zm); h.renderOrder = LINES; this.pathRoot.add(h);
          }
        }
      });
    }
  }

  /** The points of a path as they are now, while some of them are being moved. */
  #pointsNow(rows) { return this.moved?.size ? rows.map((r) => this.moved.get(r) || r) : rows; }
  /** Draws a path again where its points are being pulled to, with everything that follows it. */
  #bend(path) {
    const table = path.zone.pointsOf(path.row); if (!table) return; const rows = this.#pointsNow(table.rows);
    for (const o of this.pathRoot.children) {
      if (o.userData.path === path) restroke(o, pathLine(path.row, rows)); const f = o.userData.flight; if (f && f.zone === path.zone && f.row.CommonPath_ID === path.row.l_id) { const pts = this.#arc(f); o.visible = !!pts; if (pts) restroke(o, pts); }
      const arm = o.userData.arm; if (arm?.path === path) { const r = this.moved.get(arm.row) || arm.row, n = arm.handle; o.geometry.attributes.position.setXYZ(0, r.pnt0_x, r.pnt0_y, r.pnt0_z); o.geometry.attributes.position.setXYZ(1, r[`pnt${n}_x`], r[`pnt${n}_y`], r[`pnt${n}_z`]); o.geometry.attributes.position.needsUpdate = true; }
    }
    for (const p of this.points) if (p.path === path && this.moved.has(p.row)) { const r = this.moved.get(p.row), n = p.handle; p.mesh.matrix.makeTranslation(r[`pnt${n}_x`], r[`pnt${n}_y`], r[`pnt${n}_z`]).premultiply(p.zm); p.mesh.matrixWorld.copy(p.mesh.matrix); p.border?.matrixWorld.copy(p.mesh.matrix); }
    for (const e of this.entries.values()) {
      if (e.row.CommonPath_ID !== path.row.l_id || e.zone !== path.zone || !e.visible) continue;
      if (e.line && /Wire/.test(e.row.name)) restroke(e.line, gravityLines(e.row, this.#wire(e), this.arrows !== false));
      if (isPlacedLauncher(e)) {
        const row = e.temp || e.row, m = this.#launcherMatrix(e, row, true);
        if (e.slots?.length) { e.copies = [m]; e.slots.forEach(([set, i]) => { set.list[i][1] = m; m.toArray(set.matrices, i * 16); for (const x of set.meshes) x.instanceMatrix.needsUpdate = true; }); }
        if (e.mark && e.mark[0].userData.list?.[e.mark[1]] === e) { e.mark[0].setMatrixAt(e.mark[1], this.#launcherMatrix(e, row, false)); e.mark[0].instanceMatrix.needsUpdate = true; }
      }
      if (e.slots?.length > 1 && GROUPS[e.row.name]?.rail) { const at = this.#copies(e); e.slots.forEach(([set, i], k) => { at[k % at.length].toArray(set.matrices, i * 16); for (const x of set.meshes) x.instanceMatrix.needsUpdate = true; }); }
    }
  }

  // ---- Light, scenario, visibility ------------------------------------------------------------
  /** The light table of the galaxy; override: one set for everything (to try it out). */
  setLighting(lighting, override = null) { this.lighting = lighting; this.lightOverride = override; if (this.library && lighting) { this.library.lights.set(lighting.rows); if (this.stage) this.layout(); } this.dirty = true; }
  // As in the game: the light area with the highest priority around an object decides its light.
  #lightFinder() {
    const L = this.lighting; if (!L || !L.rows.length) return () => 0;
    if (this.lightOverride !== null) return () => this.lightOverride;
    const p = V(), outside = L.defaultIndex, areas = [...this.entries.values()].filter((e) => e.kind === 'area' && e.on && /^LightCtrl/.test(e.row.name)).sort((a, b) => (b.row.Obj_arg1 ?? -1) - (a.row.Obj_arg1 ?? -1)).map((e) => ({ row: e.row, inverse: e.pose.clone().invert(), index: L.indexFor(e.zone.name, e.row.Obj_arg0) }));
    return (m) => { for (const a of areas) if (insideArea(a.row, p.setFromMatrixPosition(m).applyMatrix4(a.inverse))) return a.index; return outside; };
  }
  setScenario(n) { this.scenario = n; this.sync(); }
  /** The first star in which something of the galaxy is there, or 0. */
  starOf(e) { for (const { ScenarioNo: n } of this.stage?.scenarios?.rows || []) if (this.stage.layerOn(e.zone.name, e.layer, n) && e.inst.layers.every(([z, l]) => this.stage.layerOn(z, l, n))) return n; return 0; }
  setIsolated(zone) { this.isolated = zone; this.sync(); }
  setShow(kind, on) { this.show[kind] = on; this.sync(); }
  /** The figures at the start points are not there in the game: away with them while a camera is looked through. */
  hideStarts(on) { if (!!this.noStarts === on) return; this.noStarts = on; this.sync(); }
  setView(v) { this.view = v; this.kcl.layer(); this.dirty = true; }
  setPlaying(on) { this.playing = on; this.dirty = true; this.emit('playing', on); }
  setMode(mode) { this.mode = mode; if (mode !== 'select') this.gizmo.setMode(mode); this.#attachGizmo(); }
  setSpace(s) { this.space = s; this.gizmo.setSpace(s); this.#attachGizmo(); }
  setSnap(move, turn) { this.snap = { move, turn }; this.gizmo.setTranslationSnap(move || null); this.gizmo.setRotationSnap(turn ? turn * DEG : null); this.gizmo.setScaleSnap(null); }

  // ---- Collision -------------------------------------------------------------------------------
  /** Loads the models with these names again, after their archives changed. */
  reload(names) { const set = new Set(names); let any = false; for (const e of this.entries.values()) if (e.assets?.some((a) => set.has(a.name)) || (e.assets && set.has(e.modelName?.split('|')[0]))) { e.assets = null; any = true; } if (any) this.sync(); else this.refreshCollision(); }
  refreshCollision() { this.kcl.layer(); this.dirty = true; }
  /** What the left button does instead of selecting and moving things (painting collision, drawing a shape):
   *  { type, cursor, quiet, down(ev), move(ev, down), up(ev, down), hover(ev), alt(ev), menu(ev) }, or null. quiet: no marks and lines meanwhile. */
  setTool(tool) { this.tool = tool; this.fly.onWheel = tool?.wheel || null; this.fly.setCursor(tool?.cursor || ''); this.kcl.outline(null); if (this.hover) { this.hover = null; this.#highlight(); this.emit('hover', null); } this.setQuiet(this.quiet); this.kcl.layer(); this.#attachGizmo(); this.dirty = true; }
  /** Something of a tool held by the arrows: { at, start(), move(delta), end(delta) } with the change as a matrix. */
  setHold(hold) { this.hold = hold; this.#attachGizmo(); }

  // ---- Picking -----------------------------------------------------------------------------------
  #ray(ev) {
    const r = this.canvas.getBoundingClientRect(), x = ((ev.clientX - r.left) / r.width) * 2 - 1, y = -((ev.clientY - r.top) / r.height) * 2 + 1, c = new THREE.Raycaster();
    c.setFromCamera(new THREE.Vector2(x, y), this.camera); return c.ray;
  }
  #facing(m) { const p = V(), q = new THREE.Quaternion(), s = V(); m.decompose(p, q, s); return new THREE.Matrix4().compose(p, this.camera.quaternion, s); }
  /** Nearest thing under the pointer. solid: only real surfaces (to put things on). */
  pick(ev, { solid = false, skip = null } = {}) {
    const ray = this.#ray(ev), sphere = new THREE.Sphere(), inv = new THREE.Matrix4(), local = new THREE.Ray();
    let best = null;
    if (this.root.visible || solid) for (const set of this.instanced.values()) {
      if (set.sky) continue;
      const asset = set.asset, flat = asset.flat;
      if (flat && (solid || asset.name === 'BlackHoleRange')) continue; // nothing stands on it, and one can click through the whirl
      const bound = asset.pickSphere();
      if (!bound) continue;
      for (const [e, placed] of set.list) {
        if (skip?.has(e.key)) continue;
        const m = flat ? this.#facing(placed) : placed;
        if (Math.abs(m.determinant()) < 1e-12) continue;
        sphere.copy(bound).applyMatrix4(m);
        if (!ray.intersectsSphere(sphere)) continue;
        if (best && sphere.center.distanceTo(ray.origin) - sphere.radius > best.d) continue;
        inv.copy(m).invert();
        local.copy(ray).applyMatrix4(inv);
        const hit = asset.raycastLocal(local);
        if (!hit) continue;
        const p = hit.point.clone().applyMatrix4(m), d = p.distanceTo(ray.origin);
        if (!best || d < best.d) {
          const n = hit.face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(m)).normalize();
          if (n.dot(ray.direction) > 0) n.negate();
          best = { d, point: p, normal: n, entry: e, asset };
        }
      }
    }
    if (solid) return best;
    const px = (2 * Math.tan(this.camera.fov * Math.PI / 360)) / Math.max(1, this.canvas.clientHeight);
    // Markers and path points are small: easier to grab when visible on a surface, without stealing clicks from foreground objects.
    const near = (p, size) => {
      const t = V().copy(p).sub(ray.origin).dot(ray.direction);
      if (t <= 0) return null;
      const d = p.distanceTo(ray.origin);
      return ray.distanceToPoint(p) < Math.max(size, d * px * 10) ? d : null;
    };
    let small = null;
    const marks = this.markRoot.visible ? this.markList : [];
    const pts = this.pathRoot.visible ? this.points : [];
    for (const e of [...marks, ...pts]) {
      const p = V().setFromMatrixPosition(e.world), isPoint = e.kind === 'point';
      const d = near(p, isPoint ? (e.handle ? 28 : 48) : 48), bias = isPoint ? 80 : 65;
      if (d !== null && (!small || d < small.d) && (!best || d < best.d + bias)) small = { d, point: p, entry: e };
    }
    if (small) return small;
    const lines = [...(this.lineRoot.visible ? this.lineRoot.children : []), ...(this.pathRoot.visible ? this.pathRoot.children : [])];
    let line = null;
    const maxTan = px * 7;
    for (const l of lines) {
      if (!l.visible) continue;
      const thin = l.userData.thin; if (!thin) continue;
      const e = l.userData.entry || l.userData.path;
      const h = pickLineSegments(ray, thin, l.matrixWorld, maxTan, line ? line.d : (best?.d ?? Infinity));
      if (h) line = { d: h.d, point: h.point, entry: e };
    }
    return line || best;
  }

  // ---- Selection ------------------------------------------------------------------------------------
  select(keys, { add = false, toggle = false } = {}) {
    if (this.rig.active) { this.rig.active = null; this.rig.paint(); } if (this.flights.job?.entry && !keys.includes(this.flights.job.entry.key)) this.flights.stop();
    const hadHiddenLine = [...this.selection].some((k) => { const e = this.entries.get(k); return e && LINED.has(e.kind) && !this.show[e.kind]; });
    if (!add && !toggle) this.selection.clear();
    for (const k of keys) if (toggle && this.selection.has(k)) this.selection.delete(k); else this.selection.add(k);
    if (!this.show.path && (this.pathRoot.children.length > 0 || [...this.selection].some((k) => { const e = this.entries.get(k); return e && (e.kind === 'path' || e.kind === 'point' || (e.row?.CommonPath_ID ?? -1) >= 0); }))) this.#paths();
    for (const k of [...this.selection]) if (!this.entries.has(k)) this.selection.delete(k);
    const hasHiddenLine = [...this.selection].some((k) => { const e = this.entries.get(k); return e && LINED.has(e.kind) && !this.show[e.kind]; });
    if (hadHiddenLine || hasHiddenLine) this.#lines();
    else this.#highlight();
    this.#attachGizmo(); this.emit('selection', this.selected());
  }
  selected() { return [...this.selection].map((k) => this.entries.get(k)).filter(Boolean); }
  keyOfRow(row) { const id = rowId(row); for (const [k, e] of this.entries) if (e.row === row && (e.kind !== 'point' || e.handle === 0)) return k; return `main|${id}`; }
  boundsOf(e) {
    const box = new THREE.Box3();
    if (e.drawn && e.assets?.length && !isSky(e.row.name)) for (const a of e.assets) for (const m of e.copies || [e.world]) box.union(a.bounds.clone().applyMatrix4(m));
    if (e.line && (box.isEmpty() || isHole(e))) { e.line.geometry.computeBoundingBox(); box.union(e.line.geometry.boundingBox.clone().applyMatrix4(e.pose)); }
    if (e.kind === 'path') { const t = e.zone.pointsOf(e.row); if (t) for (const p of t.rows) box.expandByPoint(new THREE.Vector3(p.pnt0_x, p.pnt0_y, p.pnt0_z).applyMatrix4(e.zm)); }
    if (box.isEmpty()) box.setFromCenterAndSize(V().setFromMatrixPosition(e.world), new THREE.Vector3(200, 200, 200));
    return box;
  }
  /** Most of what stands in a placed zone: things far away from the rest do not count. */
  #contentsOf(zone) {
    const at = [...this.entries.values()].filter((e) => (e.kind === 'object' || e.kind === 'mappart') && e.inst?.chain.at(-1) === zone.row && e.visible && !isSky(e.row.name)); if (!at.length) return null;
    const p = at.map((e) => V().setFromMatrixPosition(e.world)), middle = new THREE.Vector3(...['x', 'y', 'z'].map((k) => p.map((v) => v[k]).sort((a, b) => a - b)[p.length >> 1])), box = new THREE.Box3();
    at.map((e, i) => [e, p[i].distanceTo(middle)]).sort((a, b) => a[1] - b[1]).slice(0, Math.max(1, Math.ceil(at.length * 0.8))).forEach(([e]) => box.union(this.boundsOf(e))); return box.union(new THREE.Box3().setFromCenterAndSize(middle, new THREE.Vector3(1600, 1600, 1600))); // its models may still be loading
  }
  focus(entries = this.selected(), { upright = true } = {}) {
    if (!entries.length) return this.frameAll();
    const box = new THREE.Box3(); for (const e of entries) box.union((e.kind === 'zone' && this.#contentsOf(e)) || this.boundsOf(e));
    const s = box.getBoundingSphere(new THREE.Sphere());
    const up = upright && entries.length === 1 && entries[0].kind !== 'path' && entries[0].kind !== 'point' ? new THREE.Vector3(0, 1, 0).transformDirection(entries[0].pose) : null;
    this.fly.focus(s.center, Math.max(150, Math.min(s.radius, 40000)), up);
  }
  /** Shows how a black hole swallows Mario, from where both can be seen. */
  swallow(e) {
    const middle = V().setFromMatrixPosition(e.pose), wide = Math.max(300, this.holes.roomFor(e)), at = middle.clone().project(this.camera), room = Math.tan(this.camera.fov * Math.PI / 360) * middle.distanceTo(this.camera.position);
    if (at.z > 1 || Math.abs(at.x) > 0.6 || Math.abs(at.y) > 0.6 || room < wide * 0.8 || room > wide * 2) this.fly.focus(middle, wide, this.fly.up.clone());
    return this.holes.swallow(e);
  }
  focusBox(box) { const s = box.getBoundingSphere(new THREE.Sphere()); this.fly.focus(s.center, Math.max(300, s.radius * 1.6), this.fly.up.clone()); }
  /** Looks at the first start point of the galaxy, or at everything. */
  frameAll() {
    const start = [...this.entries.values()].find((e) => e.kind === 'start' && e.visible && !e.inst.chain.length) || [...this.entries.values()].find((e) => e.kind === 'start' && e.visible);
    if (start) { const p = V().setFromMatrixPosition(start.world), up = new THREE.Vector3(0, 1, 0).transformDirection(start.pose), back = new THREE.Vector3(0, 0, -1).transformDirection(start.pose); this.fly.lookFrom(p.clone().addScaledVector(up, 900).addScaledVector(back, 1900), p.clone().addScaledVector(up, 150), up); return; }
    const box = new THREE.Box3(); for (const e of this.entries.values()) if (e.visible && e.kind !== 'path') box.expandByPoint(V().setFromMatrixPosition(e.world));
    if (!box.isEmpty()) { const s = box.getBoundingSphere(new THREE.Sphere()); this.fly.focus(s.center, Math.max(500, s.radius * 0.6), new THREE.Vector3(0, 1, 0)); }
  }

  /** Looks straight down at the selection, or at what is in front of the camera. */
  topView() {
    const list = this.selected(), up = this.fly.up.clone(), box = new THREE.Box3(); for (const e of list) box.union(this.boundsOf(e));
    if (box.isEmpty()) for (const e of this.entries.values()) if (e.visible && e.drawn && !isSky(e.row.name)) box.union(this.boundsOf(e));
    if (box.isEmpty()) return;
    const s = box.getBoundingSphere(new THREE.Sphere()), d = Math.max(400, Math.min(s.radius, 60000)) / Math.sin(this.camera.fov * Math.PI / 360);
    this.fly.lookFrom(s.center.clone().addScaledVector(up, d), s.center.clone().addScaledVector(new THREE.Vector3(up.y, up.z, up.x).cross(up).normalize(), d * 0.02), up);
  }

  // ---- Moving things -----------------------------------------------------------------------------------
  // What moves with the selection: a path moves with all of its points.
  #moving(list = this.selected()) {
    const out = new Map(); for (const e of list) if (e.kind !== 'path') out.set(e.key, e); else for (const p of this.points) if (p.path === e && !p.handle) out.set(p.key, p);
    for (const [k, e] of [...out]) if (e.handle && out.has(k.replace(/\.\d$/, '.0'))) out.delete(k); // a point takes its handles along
    return [...out.values()];
  }
  #attachGizmo() {
    const list = this.#moving(), held = this.rig.current, tool = this.hold;
    if (tool && this.mode !== 'select') { this.pivot.position.copy(tool.at); this.pivot.quaternion.identity(); this.pivot.scale.setScalar(1); this.gizmo.setMode(this.mode); this.gizmo.setSpace(this.mode === 'scale' ? 'local' : 'world'); this.pivot.updateMatrixWorld(); this.gizmo.attach(this.pivot); this.dirty = true; return; }
    if (held && this.mode !== 'select' && !this.tool && !this.placing) { this.pivot.position.copy(held.at); this.pivot.quaternion.identity(); if (held.look) this.pivot.quaternion.copy(held.mark.quaternion); this.pivot.scale.setScalar(1); this.gizmo.setMode(this.mode === 'rotate' && held.turns ? 'rotate' : 'translate'); this.gizmo.setSpace(this.space); this.pivot.updateMatrixWorld(); this.gizmo.attach(this.pivot); this.dirty = true; return; }
    if (this.mode !== 'select') this.gizmo.setMode(this.mode);
    if (!this.showGizmo || !list.length || this.mode === 'select' || this.tool || this.placing) { this.gizmo.detach(); this.gizmo.axis = null; if (!this.gizmo.dragging) this.fly.enabled = true; if (this.cursorPos) this.hoverDirty = true; this.dirty = true; return; }
    const c = V(); for (const e of list) c.add(V().setFromMatrixPosition(e.world)); c.multiplyScalar(1 / list.length);
    this.pivot.position.copy(c); this.pivot.quaternion.identity(); this.pivot.scale.setScalar(1);
    if (list.length === 1 && list[0].kind !== 'point') this.pivot.quaternion.setFromRotationMatrix(this.mode === 'rotate' ? list[0].pose : this.poseOf(list[0]));
    this.gizmo.setSpace(this.mode === 'scale' || (this.space === 'local' && list.length === 1) ? 'local' : 'world');
    this.pivot.updateMatrixWorld(); this.gizmo.attach(this.pivot); this.dirty = true;
  }
  attachGizmo() { if (!this.gizmo.dragging) this.#attachGizmo(); }
  moveGizmo(p) { if (this.gizmo.object) { this.pivot.position.copy(p); this.pivot.updateMatrixWorld(); } }
  ray(ev) { return this.#ray(ev); }
  #gizmoDrag(on) {
    this.fly.enabled = !on;
    if (this.hold) { if (on) { this.held = this.pivot.matrixWorld.clone().invert(); this.hold.start?.(); } else { this.pivot.updateMatrixWorld(); const by = this.pivot.matrixWorld.clone().multiply(this.held); this.held = null; this.hold.end(by); } return; }
    if (this.rig.current) { if (on) this.rig.take(); else this.rig.release(); return; }
    if (on) { this.drag = { list: this.#moving(), start: this.pivot.matrixWorld.clone(), rows: new Map() }; for (const e of this.drag.list) this.drag.rows.set(e, { ...e.row, pose: e.pose.clone(), world: e.world.clone() }); }
    else if (this.drag) { const d = this.drag; this.drag = null; if (this.cursorPos) this.hoverDirty = true; this.#commit(d, { translate: 'Move', rotate: 'Turn', scale: 'Scale' }[this.mode]); }
  }
  // The new row values of an entry moved by the pivot. Rows are changed only when the drag ends.
  #valuesFor(e, was, start) {
    this.pivot.updateMatrixWorld();
    const out = {}, delta = this.pivot.matrixWorld.clone().multiply(start.clone().invert()), inv = e.zm.clone().invert();
    if (e.kind === 'point') { const move = (n) => { const p = new THREE.Vector3(was[`pnt${n}_x`], was[`pnt${n}_y`], was[`pnt${n}_z`]).applyMatrix4(e.zm).applyMatrix4(delta).applyMatrix4(inv); [out[`pnt${n}_x`], out[`pnt${n}_y`], out[`pnt${n}_z`]] = p.toArray().map(round); }; if (e.handle === 0) [0, 1, 2].forEach(move); else move(e.handle); return out; }
    if (this.mode === 'scale') {
      const s = this.pivot.scale.clone(); if (e.row.name === 'BlackHole') s.setScalar([s.x, s.y, s.z].sort((a, b) => Math.abs(b - 1) - Math.abs(a - 1))[0]); // it only has one size
      out.scale_x = round(was.scale_x * s.x); out.scale_y = round(was.scale_y * s.y); out.scale_z = round(was.scale_z * s.z);
      if (this.drag?.list.length > 1) { const c = V().setFromMatrixPosition(start), p = V().setFromMatrixPosition(was.world).sub(c).multiply(s).add(c).applyMatrix4(inv); [out.pos_x, out.pos_y, out.pos_z] = p.toArray().map(round); }
      return out;
    }
    const m = inv.multiply(delta).multiply(was.pose), p = V(), q = new THREE.Quaternion(), k = V(); m.decompose(p, q, k);
    [out.pos_x, out.pos_y, out.pos_z] = p.toArray().map(round);
    if (this.mode === 'rotate') [out.dir_x, out.dir_y, out.dir_z] = eulerDegrees(q);
    return out;
  }
  #gizmoMove() {
    if (this.hold && this.held && this.gizmo.dragging) { this.pivot.updateMatrixWorld(); this.hold.move(this.pivot.matrixWorld.clone().multiply(this.held)); this.dirty = true; return; }
    if (this.rig.drag) { this.rig.moved(this.pivot.position, this.pivot.quaternion); return; }
    const d = this.drag; if (!d) return;
    const skip = this.groundSnap && this.mode === 'translate' ? new Set(d.list.map((e) => e.key)) : null;
    for (const e of d.list) { const row = { ...d.rows.get(e), ...this.#valuesFor(e, d.rows.get(e), d.start) }; if (skip && e.kind !== 'point') this.#toGround(e, row, skip); this.#preview(e, row); }
    this.#bendMoved(d.list);
    this.emit('dragging', d.list[0]);
  }
  // Puts a moved row back on the surface under it ("under" is where the object's own feet point).
  #toGround(e, row, skip) {
    const p = new THREE.Vector3(row.pos_x, row.pos_y, row.pos_z).applyMatrix4(e.zm), up = new THREE.Vector3(0, 1, 0).transformDirection(e.zm.clone().multiply(rowMatrix(row, false))), hit = this.castRay(p.clone().addScaledVector(up, 1000), up.clone().negate(), skip);
    if (hit) { const q = hit.point.applyMatrix4(e.zm.clone().invert()); row.pos_x = round(q.x); row.pos_y = round(q.y); row.pos_z = round(q.z); }
  }
  #bendMoved(list) { for (const p of new Set(list.filter((e) => e.kind === 'point').map((e) => e.path))) this.#bend(p); }
  // Shows an entry at other values without touching its row.
  #preview(e, row) {
    e.temp = row;
    if (e.kind === 'point') { const now = (this.moved ??= new Map()).get(e.row) || { ...e.row }; for (const n of e.handle ? [e.handle] : [0, 1, 2]) for (const a of 'xyz') now[`pnt${n}_${a}`] = row[`pnt${n}_${a}`]; this.moved.set(e.row, now); this.dirty = true; return; }
    const launcher = isPlacedLauncher(e), hole = isHole(e);
    const world = launcher ? this.#launcherMatrix(e, row, true) : e.zm.clone().multiply(rowMatrix(row)), pose = launcher ? this.#launcherMatrix(e, row, false) : e.zm.clone().multiply(rowMatrix(row, false)), from = e.world.clone().invert();
    if (hole) this.holes.place(e, row, pose);
    if (launcher) for (const o of this.pathRoot.children) if (o.userData.flight === e) { const pts = this.#arc(e); o.visible = !!pts; if (pts) restroke(o, pts); }
    for (const [set, i] of e.slots || []) { const m = hole ? this.#copies(e, row, pose)[0] : launcher ? world : new THREE.Matrix4().fromArray(set.list[i][1].elements).premultiply(from).premultiply(world); m.toArray(set.matrices, i * 16); for (const x of set.meshes) x.instanceMatrix.needsUpdate = true; }
    if (e.mark && e.mark[0].userData.list?.[e.mark[1]] === e) { e.mark[0].setMatrixAt(e.mark[1], pose); e.mark[0].instanceMatrix.needsUpdate = true; }
    if (e.line) { e.line.matrix.copy(pose); e.line.matrixWorld.copy(pose); if (this.mode === 'scale' && this.gizmo.dragging) restroke(e.line, this.#outline(e, row)); }
    if (e.areaFill) { const spec = volumeSpec(e.kind, row); if (spec) { e.areaFill.matrix.copy(pose).scale(V().fromArray(spec.scale)); e.areaFill.matrixWorld.copy(e.areaFill.matrix); } }
    this.dirty = true;
  }
  #commit(d, label) {
    this.moved = null;
    const changes = d.list.filter((e) => e.temp).map((e) => { const values = {}; for (const k in e.temp) if (k in e.row && e.temp[k] !== e.row[k]) values[k] = e.temp[k]; e.temp = null; return { entry: e, values }; }).filter((c) => Object.keys(c.values).length);
    if (changes.length) this.emit('change', { label, changes }); else this.sync();
  }
  /** Position and turn that stand an object up on a surface, keeping where it faces. */
  standOn(point, normal, zm, facing = null) {
    const inv = zm.clone().invert(), p = point.clone().applyMatrix4(inv), up = normal.clone().transformDirection(inv), f = (facing ? facing.clone() : new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).negate()).transformDirection(inv);
    f.addScaledVector(up, -f.dot(up)); if (f.lengthSq() < 1e-6) f.set(1, 0, 0).addScaledVector(up, -up.x); f.normalize();
    const side = V().crossVectors(up, f), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, f)), [x, y, z] = eulerDegrees(q);
    return { pos_x: round(p.x), pos_y: round(p.y), pos_z: round(p.z), dir_x: x, dir_y: y, dir_z: z };
  }
  /** Drops the selected objects onto the surface below them. */
  dropToGround(entries = this.selected()) {
    const skip = new Set(entries.map((e) => e.key)), changes = [];
    for (const e of entries) {
      if (e.kind === 'point' || e.kind === 'path') continue;
      const p = V().setFromMatrixPosition(e.world), up = new THREE.Vector3(0, 1, 0).transformDirection(e.pose), hit = this.castRay(p.clone().addScaledVector(up, 200), up.clone().negate(), skip);
      if (hit) { const values = this.standOn(hit.point, up, e.zm, new THREE.Vector3(0, 0, 1).transformDirection(e.pose)); changes.push({ entry: e, values: { pos_x: values.pos_x, pos_y: values.pos_y, pos_z: values.pos_z } }); }
    }
    return changes;
  }
  castRay(origin, direction, skip = new Set()) {
    const ray = new THREE.Ray(origin, direction.normalize()), sphere = new THREE.Sphere(), inv = new THREE.Matrix4(), local = new THREE.Ray(); let best = null;
    for (const set of this.instanced.values()) if (!set.sky && !set.asset.flat) {
      const asset = set.asset, bound = asset.pickSphere(); if (!bound) continue;
      for (const [e, m] of set.list) {
        if (skip.has(e.key) || Math.abs(m.determinant()) < 1e-12) continue;
        sphere.copy(bound).applyMatrix4(m); if (!ray.intersectsSphere(sphere)) continue;
        inv.copy(m).invert(); local.copy(ray).applyMatrix4(inv);
        const hit = asset.raycastLocal(local); if (!hit) continue;
        const p = hit.point.clone().applyMatrix4(m), d = p.distanceTo(origin);
        if (!best || d < best.d) best = { d, point: p, normal: hit.face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(m)).normalize(), entry: e };
      }
    }
    return best;
  }

  /** The nearest surface within reach of a point, whatever side it is on. first: a direction to prefer. */
  nearestGround(p, reach, first = null, skip = new Set()) {
    let best = null; const N = 92, golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = first ? -1 : 0; i < N; i++) { const y = 1 - (2 * i + 1) / N, r = Math.sqrt(Math.max(0, 1 - y * y)), d = i < 0 ? first.clone() : V().set(Math.cos(golden * i) * r, y, Math.sin(golden * i) * r), h = this.castRay(p, d, skip), far = h && h.d * (i < 0 ? 0.8 : 1); if (h && h.d <= reach && (!best || far < best.far)) best = { ...h, far }; }
    // Once more, straight at the surface found: the rays were spread out.
    if (best) { const n = best.normal.clone(); if (n.dot(V().subVectors(p, best.point)) < 0) n.negate(); const h = this.castRay(p, n.negate(), skip); if (h && h.d < best.d) best = h; } return best;
  }

  // ---- Placing new things -----------------------------------------------------------------------------
  /** options: { name, kind, assets, onPlace(values), keep } — follows the pointer until a click. */
  startPlacing(options) {
    this.placing = options; this.gizmo.detach(); this.gizmo.axis = null; this.#clearGhost();
    if (options.assets?.length) for (const a of options.assets) { const g = a.toGroup(); this.ghostRoot.add(g); }
    else { const m = new THREE.Mesh(new THREE.OctahedronGeometry(60), new THREE.MeshLambertMaterial({ color: KINDS[options.kind]?.color || 0xffffff })); this.ghostRoot.add(m); }
    this.ghostRoot.visible = false; this.canvas.focus(); this.emit('placing', options);
  }
  stopPlacing() { if (!this.placing) return; this.placing = null; this.#clearGhost(); this.#attachGizmo(); this.emit('placing', null); }
  #clearGhost() { for (const c of [...this.ghostRoot.children]) this.ghostRoot.remove(c); this.dirty = true; }
  spotAt(ev) {
    const hit = this.pick(ev, { solid: true });
    if (hit) return { point: hit.point, normal: hit.normal };
    const ray = this.#ray(ev); return { point: ray.origin.clone().addScaledVector(ray.direction, Math.max(1000, Math.min(6000, this.fly.distance || 3000))), normal: this.fly.up.clone() };
  }
  /** Position and rotation for placing a new thing in a zone, respecting alignToSurface. */
  placeValues(point, normal, zm = new THREE.Matrix4(), lift = 0) {
    if (this.alignToSurface) return this.standOn(lift ? point.clone().addScaledVector(normal, lift) : point, normal, zm);
    const p = point.clone().applyMatrix4(zm.clone().invert());
    return { pos_x: round(p.x), pos_y: round(p.y + lift), pos_z: round(p.z), dir_x: 0, dir_y: 0, dir_z: 0 };
  }
  /** While something is dragged from the catalogue over the view. */
  moveGhost(ev) { if (this.placing) this.#ghostAt(ev); }
  #ghostAt(ev) { const s = this.spotAt(ev), zm = this.placing?.zm || new THREE.Matrix4(), v = this.placeValues(s.point, s.normal, zm); this.ghostRoot.matrixAutoUpdate = false; this.ghostRoot.matrix.copy(zm.clone().multiply(rowMatrix(v))); this.ghostRoot.matrixWorldNeedsUpdate = true; this.ghostRoot.visible = true; this.dirty = true; return s; }

  /** Resolves once every model asked for has arrived. */
  async whenLoaded() { if (this.pending) await new Promise((done) => { const off = this.on('loading', () => { if (!this.pending) { off(); done(); } }); }); await Promise.all(this.warming); }
  /** A picture of one object by itself, on a transparent ground. */
  async portrait(assets, w = 192, h = 144) {
    const scene = new THREE.Scene(), group = new THREE.Group(), box = new THREE.Box3(), cam = new THREE.PerspectiveCamera(28, w / h, 1, 1e6);
    for (const a of assets) { a.update(20); group.add(a.toGroup()); box.union(a.bounds); }
    await this.prepare(group.children.flatMap((g) => g.children)); scene.add(group); const s = box.getBoundingSphere(new THREE.Sphere()), r = Math.max(1, s.radius), dir = new THREE.Vector3(0.55, 0.42, 1).normalize();
    cam.near = r / 50; cam.far = r * 40; cam.position.copy(s.center).addScaledVector(dir, r / Math.sin(cam.fov * Math.PI / 360) * 0.92); cam.lookAt(s.center); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const R = this.renderer, was = R.getSize(new THREE.Vector2()), color = R.getClearColor(new THREE.Color()), alpha = R.getClearAlpha();
    if (was.x !== w || was.y !== h) R.setSize(w, h, false); R.setClearColor(0x1d1f23, 1); R.clear(); R.render(scene, cam);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(this.canvas, 0, 0);
    const px = ctx.getImageData(0, 0, w, h).data; let drawn = 0; for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - 0x1d) + Math.abs(px[i + 1] - 0x1f) + Math.abs(px[i + 2] - 0x23) > 9) drawn++;
    R.setClearColor(color, alpha); this.dirty = true; // it keeps this size, for the next one
    return drawn > w * h * 0.002 ? c : null; // nothing to see: its model is only an effect or a helper
  }

  // ---- Pointer and keys ---------------------------------------------------------------------------------
  #input() {
    const c = this.canvas, o = { signal: this.inputStop.signal }; let down = null, alt = null;
    c.addEventListener('contextmenu', (e) => e.preventDefault(), o);
    // A right click that does not turn the camera opens the menu of what is under it.
    let right = null;
    const cancelDrag = () => {
      right = null; alt = null;
      const d = down; down = null;
      this.boxEl.style.display = 'none';
      if (d?.grip) this.rig.release();
      if (d?.tool) d.tool.cancel?.();
      if (d?.slide && d.moved) this.#commit({ list: d.slide }, 'Move');
      if (!this.gizmo.dragging) this.fly.enabled = true;
    };
    c.addEventListener('pointerdown', (ev) => { if (ev.button === 2) right = { x: ev.clientX, y: ev.clientY, moved: false }; }, o);
    c.addEventListener('pointermove', (ev) => { if (right && Math.hypot(ev.clientX - right.x, ev.clientY - right.y) > 4) right.moved = true; }, o);
    c.addEventListener('pointerup', (ev) => {
      if (ev.button !== 2 || !right) return; const still = !right.moved; right = null; if (!still) return;
      if (this.placing) { this.stopPlacing(); return; } if (this.tool) { this.tool.menu?.(ev); return; }
      const h = this.pick(ev); if (h && !this.selection.has(h.entry.key)) this.select([h.entry.key]); else if (!h) this.select([]);
      this.emit('context', { x: ev.clientX, y: ev.clientY, spot: this.spotAt(ev) });
    }, o);
    c.addEventListener('pointerdown', (ev) => {
      c.focus(); if (ev.button !== 0) return; if (ev.altKey) { if (this.tool?.alt) alt = { x: ev.clientX, y: ev.clientY }; return; }
      if (this.placing) { const s = this.#ghostAt(ev), p = this.placing; p.onPlace(s, ev); if (!ev.shiftKey && !p.keep) this.stopPlacing(); return; }
      if (this.gizmo.object && (this.gizmo.dragging || this.gizmo.axis)) return;
      if (this.tool) { down = { tool: this.tool, x: ev.clientX, y: ev.clientY, moved: false }; c.setPointerCapture(ev.pointerId); this.tool.down?.(ev); return; }
      const grip = this.rig.at(ev); if (grip) { this.fly.enabled = false; down = { grip: true }; this.rig.begin(grip, ev); c.setPointerCapture(ev.pointerId); return; }
      const hit = this.pick(ev); down = { x: ev.clientX, y: ev.clientY, hit, moved: false, ev }; c.setPointerCapture(ev.pointerId);
    }, o);
    c.addEventListener('pointermove', (ev) => {
      if (this.placing) { this.#ghostAt(ev); return; }
      if (down && !(ev.buttons & 1)) { cancelDrag(); return; }
      if (down?.tool) { if (Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 4) down.moved = true; if (down.box) this.#box(down, ev); else down.tool.move?.(ev, down); return; }
      if (down?.grip) { this.rig.pull(ev); return; }
      if (!down) { this.cursorPos = { clientX: ev.clientX, clientY: ev.clientY }; if (!ev.buttons) this.hoverDirty = true; return; }
      if (!down.moved && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) < 5) return;
      if (!down.moved) {
        down.moved = true;
        let e = down.hit?.entry; const take = this.dragOnSurface && !this.quiet && e && !ev.shiftKey && !ev.ctrlKey;
        // Anything can be pulled along with the pointer. What fills the view, like a planet, has to be
        // selected first: there a drag usually means a box around what stands on it.
        if (take && !this.selection.has(e.key) && e.kind !== 'path' && !this.#fillsView(e)) { this.select([e.key]); e = this.entries.get(e.key); }
        if (take && this.selection.has(e.key)) { down.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(V().set(0, 0, 1).applyQuaternion(this.camera.quaternion), down.hit.point || V().setFromMatrixPosition(e.world)); down.slide = this.#moving(); down.skip = new Set(this.selection); down.rows = new Map(down.slide.map((x) => [x, { ...x.row }])); down.main = e; }
        else down.box = true;
        this.fly.enabled = false;
      }
      if (down.slide) this.#slide(ev, down); else this.#box(down, ev);
    }, o);
    const up = (ev) => {
      this.cursorPos = { clientX: ev.clientX, clientY: ev.clientY };
      if (!ev.buttons) this.hoverDirty = true;
      if (alt) { if (Math.hypot(ev.clientX - alt.x, ev.clientY - alt.y) < 5) this.tool?.alt?.(ev); alt = null; }
      const d = down; down = null; if (!this.gizmo.dragging) this.fly.enabled = true; if (!d) return;
      if (d.tool) { this.boxEl.style.display = 'none'; d.tool.up?.(ev, d); return; }
      if (d.grip) { this.rig.release(); return; }
      if (d.slide && d.moved) { this.#commit({ list: d.slide }, 'Move'); return; }
      if (d.box && d.moved) { this.boxEl.style.display = 'none'; this.#boxSelect(d, ev); return; }
      const e = d.hit?.entry; if (e) this.select([e.key], { toggle: ev.ctrlKey || ev.metaKey, add: ev.shiftKey }); else if (!ev.ctrlKey && !ev.shiftKey) this.select([]);
      if (e && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey) this.emit('clicked', this.entries.get(e.key));
    };
    c.addEventListener('pointerup', up, o);
    c.addEventListener('pointercancel', cancelDrag, o);
    c.addEventListener('lostpointercapture', () => { if (down) cancelDrag(); }, o);
    window.addEventListener('blur', () => { if (down || !this.fly.enabled) cancelDrag(); }, o);
    document.addEventListener('visibilitychange', () => { if (document.hidden && (down || !this.fly.enabled)) cancelDrag(); }, o);
    c.addEventListener('wheel', (ev) => { this.cursorPos = { clientX: ev.clientX, clientY: ev.clientY }; this.hoverDirty = true; }, { passive: true, signal: this.inputStop.signal });
    c.addEventListener('dblclick', (ev) => { if (!this.placing && !this.tool) { const h = this.pick(ev); if (h) this.focus([h.entry]); } }, o);
    c.addEventListener('pointerleave', () => { this.cursorPos = null; this.hoverDirty = false; this.tool?.hover?.(null); if (this.hover) { this.hover = null; this.#highlight(); this.emit('hover', null); } }, o);
  }
  #fillsView(e) { const s = this.boundsOf(e).getBoundingSphere(new THREE.Sphere()), d = s.center.distanceTo(this.camera.position); return d < s.radius * 1.2 || s.radius / d > Math.tan(this.camera.fov * Math.PI / 360) * 0.7; }
  #slide(ev, d) {
    // Along whatever surface is under the pointer, or straight across the view over empty space.
    let hit = this.pick(ev, { solid: true, skip: d.skip }); const eye = this.camera.position, was0 = d.reach ??= Math.abs(d.plane.distanceToPoint(eye)) || 1000;
    if (hit && Math.abs(hit.point.distanceTo(eye) - was0) > Math.max(1500, was0 * 0.8)) hit = null; // a planet far behind it is not where it should go
    if (!hit) { const point = this.#ray(ev).intersectPlane(d.plane, V()); if (!point) return; hit = { point, normal: null }; }
    const main = d.main, was = d.rows.get(main), where = (e) => (e.kind === 'point' ? V().setFromMatrixPosition(e.world) : V().setFromMatrixPosition(e.zm.clone().multiply(rowMatrix(d.rows.get(e))))), delta = hit.point.clone().sub(d.from ??= was ? where(main) : d.hit.point.clone());
    const align = this.alignToSurface !== ev.altKey && hit.normal && MODELLED.has(main.kind);
    for (const e of d.slide) {
      const row = d.rows.get(e), inv = e.zm.clone().invert();
      if (e === main && align) this.#preview(e, { ...row, ...this.standOn(hit.point, hit.normal, e.zm, new THREE.Vector3(0, 0, 1).transformDirection(e.zm.clone().multiply(rowMatrix(row, false)))) });
      else if (e.kind === 'point') { const out = { ...row }; for (const n of e.handle === 0 ? [0, 1, 2] : [e.handle]) { const p = new THREE.Vector3(row[`pnt${n}_x`], row[`pnt${n}_y`], row[`pnt${n}_z`]).applyMatrix4(e.zm).add(delta).applyMatrix4(inv); [out[`pnt${n}_x`], out[`pnt${n}_y`], out[`pnt${n}_z`]] = p.toArray().map(round); } this.#preview(e, out); }
      else { const p = where(e).add(delta).applyMatrix4(inv); this.#preview(e, { ...row, pos_x: round(p.x), pos_y: round(p.y), pos_z: round(p.z) }); }
    }
    this.#bendMoved(d.slide);
    this.emit('dragging', main);
  }
  #box(d, ev) { const r = this.container.getBoundingClientRect(), s = this.boxEl.style; s.display = 'block'; s.left = `${Math.min(d.x, ev.clientX) - r.left}px`; s.top = `${Math.min(d.y, ev.clientY) - r.top}px`; s.width = `${Math.abs(ev.clientX - d.x)}px`; s.height = `${Math.abs(ev.clientY - d.y)}px`; }
  #boxSelect(d, ev) {
    const r = this.canvas.getBoundingClientRect(), x0 = Math.min(d.x, ev.clientX), x1 = Math.max(d.x, ev.clientX), y0 = Math.min(d.y, ev.clientY), y1 = Math.max(d.y, ev.clientY), keys = [];
    for (const e of this.entries.values()) { if (!e.visible || e.kind === 'path' || (e.kind === 'point' && e.handle)) continue; if (isSky(e.row.name)) continue; const p = V().setFromMatrixPosition(e.world).project(this.camera); if (p.z > 1 || p.z < -1) continue; const X = r.left + (p.x + 1) / 2 * r.width, Y = r.top + (1 - p.y) / 2 * r.height; if (X >= x0 && X <= x1 && Y >= y0 && Y <= y1) keys.push(e.key); }
    this.select(keys, { add: ev.shiftKey || ev.ctrlKey });
  }
  #hoverCheck() {
    const ev = this.cursorPos;
    if (!ev || !this.hoverDirty || this.fly.active || this.placing) return;
    if (this.tool) { this.hoverDirty = false; this.tool.hover?.(this.gizmo.object && this.gizmo.axis ? null : ev); return; }
    if (this.gizmo.object && (this.gizmo.dragging || this.gizmo.axis)) {
      if (this.hover) { this.hover = null; this.#highlight(); this.emit('hover', null); }
      return;
    }
    this.hoverDirty = false;
    const grip = this.rig.at(ev); this.rig.point(grip); if (grip || this.clean) { if (this.hover) { this.hover = null; this.#highlight(); } this.emit('hover', null); return; }
    const h = this.pick(ev), k = h?.entry.key || null; this.pointer = h?.point || null;
    if (k !== this.hover) { this.hover = k; this.#highlight(); }
    this.emit('hover', h ? { entry: h.entry, point: h.point.toArray() } : null);
  }

  /** A model plays one of its animations at the frame it is told instead of its usual ones. name null: as before again. Returns whether it has that animation. */
  acts = new Map();
  act(asset, name, frame = 0) {
    const now = this.acts.get(asset); if (name === null) { if (now) { this.acts.delete(asset); asset.playIdle(); asset.update(this.time); this.dirty = true; } return !!now; }
    if (now?.name !== name) { const files = animationsOf(asset.files).get(name)?.files; if (!files?.bck) return false; asset.playIdle(); for (const [kind, f] of Object.entries(files)) asset.play(kind, f, true); }
    if (now?.name !== name || now.frame !== frame) { this.acts.set(asset, { name, frame }); asset.update(frame); this.dirty = true; } return true;
  }

  // ---- Drawing ----------------------------------------------------------------------------------------------
  #frame() {
    const now = performance.now(), dt = Math.min(0.1, (now - this.clock) / 1000); this.clock = now;
    let animated = false;
    if (this.playing && !this.paused) {
      this.time += dt * 60;
      for (const set of this.instanced.values()) if (set.list.length && set.asset.animated) { set.asset.update(this.acts.get(set.asset)?.frame ?? this.time); this.dirty = true; animated = true; }
      if (this.holes.update(this.time)) this.dirty = true;
    }
    if (!this.paused) {
      if (this.fly.update(dt)) { this.dirty = true; if (this.cursorPos && !this.fly.active) this.hoverDirty = true; }
      if (animated && this.cursorPos && !this.fly.active && now - (this.lastAnimHover || 0) > 80) { this.lastAnimHover = now; this.hoverDirty = true; }
      if (now - (this.lastHover || 0) > 30) { this.lastHover = now; this.#hoverCheck(); }
    }
    if (!this.paused) { this.holes.play(dt); this.flights.play(dt); }
    this.onBeforeFrame?.(dt);
    if (this.looks.size && !document.hidden) { for (const [canvas, [pose, cast]] of this.looks) this.#look(canvas, pose, cast); this.looks.clear(); this.dirty = true; }
    if (!this.dirty || document.hidden) return;
    this.dirty = false; this.render();
  }
  render(camera = this.camera) {
    const r = this.renderer; r.clear(); const place = this.kcl.root.visible ? this.front : this.scene; if (this.signs.parent !== place) place.add(this.signs);
    if (this.showSky && this.root.visible) { this.#placeSkies(camera); r.render(this.skyScene, camera); r.clearDepth(); }
    this.grid.visible = this.showGrid;
    for (const o of this.root.children) o.visible = o.count > 0 && !o.userData.draw?.hidden && !o.userData.waiting && !(this.through && o.userData.glass);
    this.holes.specks.visible = this.root.visible; r.render(this.scene, camera); this.kcl.render(camera); r.render(this.front, camera);
    if (camera === this.camera && !this.clean && (this.gizmo.object || !this.rig.empty)) { this.rig.fit(camera); r.clearDepth(); r.render(this.overlay, camera); }
    this.emit('frame');
  }
  // Skies stay centred on the camera, as in the game.
  #placeSkies(camera) {
    const p = V().setFromMatrixPosition(camera.matrixWorld);
    for (const e of this.skies || []) for (const [set, i] of e.slots) { const m = e.world.clone().setPosition(p); m.toArray(set.matrices, i * 16); for (const x of set.meshes) x.instanceMatrix.needsUpdate = true; }
    this.skyScene.children.forEach((m) => { m.visible = m.count > 0 && !m.userData.draw?.hidden && !m.userData.waiting; });
  }
  /** Draws what another camera would see, { eye, target, up, fov }, into a small canvas. cast: the actors of a cutscene. */
  lookInto(canvas, pose, cast = null) { this.#look(canvas, pose, cast); if (!this.still) this.render(); }
  /** The same with the next frame of the view: for a picture that moves. */
  lookSoon(canvas, pose, cast = null) { this.looks.set(canvas, [pose, cast]); }
  #look(canvas, pose, cast) {
    const { width, height } = this.canvas, aspect = width / height, want = canvas.width / canvas.height, half = Math.tan(pose.fov * Math.PI / 360);
    // The frame is cut out of a picture of the whole view: when that is narrower, it takes in more above and below.
    const c = new THREE.PerspectiveCamera(Math.atan(aspect < want ? half * want / aspect : half) * 360 / Math.PI, aspect, this.camera.near, this.camera.far); c.position.copy(pose.eye); c.up.copy(pose.up); c.lookAt(pose.target); c.updateMatrixWorld();
    const hidden = [this.markRoot, this.overlay, this.grid, this.pathRoot, this.areaFillRoot, this.holes.areas, this.kcl.root, ...this.rig.back.children.filter((o) => !o.isGroup)].filter(Boolean).map((o) => [o, o.visible]); for (const [o] of hidden) o.visible = false; const lines = this.lineRoot?.visible; if (this.lineRoot) this.lineRoot.visible = false;
    this.through = true; cast?.enter(); this.render(c); cast?.leave(); this.through = false; const g = canvas.getContext('2d'), s = Math.max(canvas.width / width, canvas.height / height); g.drawImage(this.canvas, (canvas.width - width * s) / 2, (canvas.height - height * s) / 2, width * s, height * s);
    for (const [o, v] of hidden) o.visible = v; if (this.lineRoot) this.lineRoot.visible = lines;
  }
  screenshot(w = 640, h = 360) { const { width, height } = this.canvas; this.render(); const c = document.createElement('canvas'); c.width = w; c.height = h; const s = Math.max(w / width, h / height); c.getContext('2d').drawImage(this.canvas, (w - width * s) / 2, (h - height * s) / 2, width * s, height * s); return c; }
}
/** Lines are drawn after what is solid and before what can be seen through (1000 and up): clouds, water and lights have clear parts that would cut the lines behind them, and so only lie over them. */
const LINES = 500;
const SELECTED = new THREE.Color(1, 0.75, 0.2), HOVER = new THREE.Color(1, 1, 1);
const AREA_FILL_SEL = new THREE.MeshBasicMaterial({ color: 0xffb52e, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
const AREA_FILL_HOV = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
const AREA_GEOMS = {};
function areaGeom(shape) {
  if (AREA_GEOMS[shape]) return AREA_GEOMS[shape];
  if (shape === 'cube') return (AREA_GEOMS[shape] = new THREE.BoxGeometry(2, 2, 2).translate(0, 1, 0));
  if (shape === 'centre') return (AREA_GEOMS[shape] = new THREE.BoxGeometry(2, 2, 2));
  if (shape === 'sphere') return (AREA_GEOMS[shape] = new THREE.SphereGeometry(1, 32, 20));
  if (shape === 'cylinder') return (AREA_GEOMS[shape] = new THREE.CylinderGeometry(1, 1, 2, 32).translate(0, 1, 0));
  if (shape === 'cone') return (AREA_GEOMS[shape] = new THREE.ConeGeometry(1, 1, 32).translate(0, 0.5, 0));
  if (shape === 'bowl') {
    const dome = new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).toNonIndexed();
    const cap = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2).toNonIndexed();
    const a = dome.attributes.position.array, b = cap.attributes.position.array;
    const pos = new Float32Array(a.length + b.length);
    pos.set(a, 0); pos.set(b, a.length);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.computeVertexNormals();
    dome.dispose(); cap.dispose();
    return (AREA_GEOMS[shape] = g);
  }
  return null;
}
const pathLine = (row, rows) => endToEnd(pathCurve(row, rows, 48));
// Path cubes: 100-unit main points and 50-unit control handles, solid path colour with crisp white cube borders.
const POINTS = {}, pointMaterial = (color) => (POINTS[color] ??= new THREE.MeshBasicMaterial({ color, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
const ARMS = {}, armMaterial = (color) => (ARMS[color] ??= new THREE.LineBasicMaterial({ color }));
const POINT = new THREE.BoxGeometry(100, 100, 100), HANDLE = new THREE.BoxGeometry(50, 50, 50);
const POINT_EDGE = new THREE.EdgesGeometry(POINT).scale(1.004, 1.004, 1.004), HANDLE_EDGE = new THREE.EdgesGeometry(HANDLE).scale(1.004, 1.004, 1.004);
const CUBE_BORDER = new THREE.LineBasicMaterial({ color: 0xffffff });
const _segA = new THREE.Vector3(), _segB = new THREE.Vector3(), _segSphere = new THREE.Sphere();
/** Closest line segment hit within a screen-space angular radius `maxTan` (evaluated at actual hit depth, not the bounding sphere center). */
export function pickLineSegments(ray, thin, matrixWorld, maxTan, maxDist = Infinity) {
  const pos = thin.geometry?.attributes?.position;
  if (!pos || pos.count < 2) return null;
  if (!thin.geometry.boundingSphere) thin.geometry.computeBoundingSphere();
  _segSphere.copy(thin.geometry.boundingSphere).applyMatrix4(matrixWorld);
  const distCenter = _segSphere.center.distanceTo(ray.origin);
  const broadTol = Math.max(2, (distCenter + _segSphere.radius) * maxTan);
  if (distCenter - _segSphere.radius - broadTol >= maxDist) return null;
  if (ray.distanceToPoint(_segSphere.center) > _segSphere.radius + broadTol) return null;

  const ox = ray.origin.x, oy = ray.origin.y, oz = ray.origin.z;
  const dx = ray.direction.x, dy = ray.direction.y, dz = ray.direction.z;
  let bestD = maxDist, bx = 0, by = 0, bz = 0, found = false;
  for (let i = 0; i + 1 < pos.count; i += 2) {
    _segA.fromBufferAttribute(pos, i).applyMatrix4(matrixWorld);
    _segB.fromBufferAttribute(pos, i + 1).applyMatrix4(matrixWorld);
    const vx = _segB.x - _segA.x, vy = _segB.y - _segA.y, vz = _segB.z - _segA.z;
    const wx = ox - _segA.x, wy = oy - _segA.y, wz = oz - _segA.z;
    const b = dx * vx + dy * vy + dz * vz;
    const c = vx * vx + vy * vy + vz * vz;
    const d = dx * wx + dy * wy + dz * wz;
    const e = vx * wx + vy * wy + vz * wz;
    const denom = c - b * b;
    let s = 0, t = 0;
    if (c < 1e-12) {
      s = 0; t = Math.max(0, -d);
    } else if (denom < 1e-12) {
      const t0 = -d, t1 = b - d;
      if (t0 > 1e-3 && (t1 <= 1e-3 || t0 <= t1)) { s = 0; t = t0; }
      else if (t1 > 1e-3) { s = 1; t = t1; }
      else continue;
    } else {
      s = (e - b * d) / denom;
      if (s < 0) s = 0; else if (s > 1) s = 1;
      t = s * b - d;
      if (t < 0) { t = 0; s = Math.max(0, Math.min(1, e / c)); }
    }
    if (t <= 1e-3 || t >= bestD) continue;
    const px = _segA.x + s * vx, py = _segA.y + s * vy, pz = _segA.z + s * vz;
    const qx = ox + t * dx, qy = oy + t * dy, qz = oz + t * dz;
    const rx = px - qx, ry = py - qy, rz = pz - qz;
    const tol = Math.max(2, t * maxTan);
    if (rx * rx + ry * ry + rz * rz <= tol * tol) {
      bestD = t; bx = px; by = py; bz = pz; found = true;
    }
  }
  return found ? { d: bestD, point: new THREE.Vector3(bx, by, bz) } : null;
}
export { modelNameOf };
